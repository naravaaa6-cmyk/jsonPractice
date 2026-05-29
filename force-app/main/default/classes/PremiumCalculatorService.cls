public with sharing class PremiumCalculatorService {
    
    @AuraEnabled
    public static Decimal calculatePremium(
        String category,
    Decimal coverageAmount,
    Integer termYears,
    Integer customerAge
    ) {
        
        Decimal premium = 0;
        
        if(category == 'Life') {
            premium = (coverageAmount / 1000) * customerAge * 0.5;
        }
        
        else if(category == 'Health') {
            premium = coverageAmount * 0.01;
        }
        
        else if(category == 'Property') {
            premium = coverageAmount * 0.015;
        }
        
        else if(category == 'Auto') {
            premium = coverageAmount * 0.02;
        }
        
        return premium;
    }
    
    @AuraEnabled
    public static Id createQuote(
        String category,
    Decimal premiumAmount
    ) {
        
        Quote__c quoteRecord = new Quote__c();
        
        quoteRecord.Name = category + ' Quote';
        
        insert quoteRecord;
        
        return quoteRecord.Id;
    }
}