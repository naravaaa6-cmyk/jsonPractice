public with sharing class CrossSellEngine {
    
    @AuraEnabled(cacheable=true)
    public static List<Cross_Sell_Opportunity__c> getRecommendations(Id customerId) {
        return [
            SELECT Id, Reason__c, Estimated_Premium__c, Priority__c,
                   Insurance_Product__c, Insurance_Product__r.Name,
                   Bank_Product__c, Status__c
            FROM Cross_Sell_Opportunity__c
            WHERE Customer__c = :customerId
            AND Status__c = 'New'
            ORDER BY Priority__c ASC
        ];
    }
    
    public static void analyzeCustomer(Set<Id> customerIds) {
        List<Bank_Product__c> bankProducts = [
            SELECT Id, Customer__c, Product_Type__c, Amount__c, Status__c,
                   Linked_Property_Address__c
            FROM Bank_Product__c
            WHERE Customer__c IN :customerIds
            AND Status__c = 'Active'
        ];
        
        List<Policy__c> existingPolicies = [
            SELECT Id, Customer__c, Insurance_Product__r.Category__c, Status__c
            FROM Policy__c
            WHERE Customer__c IN :customerIds
            AND Status__c = 'Active'
        ];
        
        Map<Id, List<String>> customerPolicies = new Map<Id, List<String>>();
        for (Policy__c p : existingPolicies) {
            if (!customerPolicies.containsKey(p.Customer__c)) {
                customerPolicies.put(p.Customer__c, new List<String>());
            }
            customerPolicies.get(p.Customer__c).add(p.Insurance_Product__r.Category__c);
        }
        
        List<Insurance_Product__c> products = [
            SELECT Id, Name, Category__c, Base_Premium_Rate__c
            FROM Insurance_Product__c
            WHERE Is_Active__c = true
        ];
        
        Map<String, Id> productByCategory = new Map<String, Id>();
        for (Insurance_Product__c ip : products) {
            productByCategory.put(ip.Category__c, ip.Id);
        }
        
        List<Cross_Sell_Opportunity__c> opps = new List<Cross_Sell_Opportunity__c>();
        
        for (Bank_Product__c bp : bankProducts) {
            List<String> policies = customerPolicies.containsKey(bp.Customer__c)
                ? customerPolicies.get(bp.Customer__c)
                : new List<String>();
            
            if (bp.Product_Type__c == 'Mortgage' && !policies.contains('Property/Home Insurance')) {
                if (productByCategory.containsKey('Property/Home Insurance')) {
                    opps.add(new Cross_Sell_Opportunity__c(
                        Customer__c = bp.Customer__c,
                    Bank_Product__c = bp.Id,
                    Insurance_Product__c = productByCategory.get('Property/Home Insurance'),
                    Reason__c = 'Mortgage detected - Property Insurance recommended',
                    Priority__c = 'High',
                    Status__c = 'New',
                    Created_By_Engine__c = true,
                    Rule_Triggered__c = 'Mortgage-Property'
                        ));
                }
            }
            
            if (bp.Product_Type__c == 'Auto Loan' && !policies.contains('Auto Insurance')) {
                if (productByCategory.containsKey('Auto Insurance')) {
                    opps.add(new Cross_Sell_Opportunity__c(
                        Customer__c = bp.Customer__c,
                    Bank_Product__c = bp.Id,
                    Insurance_Product__c = productByCategory.get('Auto Insurance'),
                    Reason__c = 'Auto Loan detected - Auto Insurance recommended',
                    Priority__c = 'High',
                    Status__c = 'New',
                    Created_By_Engine__c = true,
                    Rule_Triggered__c = 'AutoLoan-Auto'
                        ));
                }
            }
        }
        
        if (!opps.isEmpty()) {
            insert opps;
        }
    }
}