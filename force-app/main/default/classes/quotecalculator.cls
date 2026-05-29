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
        
        if(category == 'Auto') {
            premium = coverageAmount * 0.02;
        }
        
        if(category == 'Property') {
            premium = coverageAmount * 0.015;
        }
        
        if(category == 'Health') {
            premium = coverageAmount * 0.01;
        }
        
        return premium;
    }
}