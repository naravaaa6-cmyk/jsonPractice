public with sharing class ClaimProcessorService {
    
    @AuraEnabled(cacheable=true)
    public static Claim__c getClaimTimeline(Id claimId) {
        
        return [
            SELECT
                Id,
                Name,
                Status__c,
                Claimed_Amount__c,
                Approved_Amount__c,
                Deductible_Applied__c,
                Net_Payout_Amount__c,
                Decision_Reason__c,
                Incident_Date__c,
                Incident_Type__c,
                Processing_Days__c,
                CreatedDate,
                LastModifiedDate
            FROM Claim__c
            WHERE Id = :claimId
            LIMIT 1
        ];
    }
    
    @AuraEnabled
    public static String approveClaim(
        Id claimId,
    Decimal approvedAmount,
    Decimal deductible,
    String reason
    ) {
        
        Claim__c claimRecord = [
            SELECT
                Id,
                Status__c
            FROM Claim__c
            WHERE Id = :claimId
            LIMIT 1
        ];
        
        claimRecord.Status__c = 'Approved';
        
        claimRecord.Approved_Amount__c =
            approvedAmount;
        
        claimRecord.Deductible_Applied__c =
            deductible;
        
        claimRecord.Decision_Reason__c =
            reason;
        
        update claimRecord;
        
        return 'Claim Approved';
    }
    
    @AuraEnabled
    public static String denyClaim(
        Id claimId,
    String denyReason
    ) {
        
        Claim__c claimRecord = [
            SELECT
                Id,
                Status__c
            FROM Claim__c
            WHERE Id = :claimId
            LIMIT 1
        ];
        
        claimRecord.Status__c = 'Denied';
        
        claimRecord.Decision_Reason__c =
            denyReason;
        
        update claimRecord;
        
        return 'Claim Denied';
    }
    
    @AuraEnabled
    public static String requestMoreInfo(
        Id claimId,
    String message
    ) {
        
        Claim__c claimRecord = [
            SELECT
                Id,
                Status__c
            FROM Claim__c
            WHERE Id = :claimId
            LIMIT 1
        ];
        
        claimRecord.Status__c =
            'Under Investigation';
        
        claimRecord.Decision_Reason__c =
            message;
        
        update claimRecord;
        
        return 'More Information Requested';
    }
    
    @AuraEnabled
    public static String fileAppeal(
        Id claimId
    ) {
        
        Claim__c claimRecord = [
            SELECT
                Id,
                Name,
                Status__c
            FROM Claim__c
            WHERE Id = :claimId
            LIMIT 1
        ];
        
        claimRecord.Status__c = 'Appealed';
        
        update claimRecord;
        
        Task appealTask = new Task();
        
        appealTask.Subject =
            'Review Claim Appeal';
        
        appealTask.Priority = 'High';
        
        appealTask.Status =
            'Not Started';
        
        appealTask.WhatId =
            claimRecord.Id;
        
        appealTask.Description =
            'Customer appealed denied claim: '
            + claimRecord.Name;
        
        insert appealTask;
        
        return 'Appeal Submitted';
    }
}