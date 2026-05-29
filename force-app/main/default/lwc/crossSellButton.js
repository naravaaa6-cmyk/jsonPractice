import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getRecommendations from '@salesforce/apex/CrossSellEngine.getRecommendations';

export default class CrossSellButton extends NavigationMixin(LightningElement) {
    @api recordId;
    recommendations = [];
    isLoading = true;

    @wire(getRecommendations, { customerId: '$recordId' })
    wiredRecs({ data, error }) {
        this.isLoading = false;
        if (data) {
            this.recommendations = data;
        } else if (error) {
            this.dispatchEvent(new ShowToastEvent({
                title: 'Error',
                message: 'Could not load recommendations',
                variant: 'error'
            }));
        }
    }

    get hasRecommendations() {
        return this.recommendations && this.recommendations.length > 0;
    }

    handleCreateQuote(event) {
        const productId = event.currentTarget.dataset.product;
        this[NavigationMixin.Navigate]({
            type: 'standard__objectPage',
            attributes: {
                objectApiName: 'Quote__c',
                actionName: 'new'
            },
            state: {
                defaultFieldValues: `Insurance_Product__c=${productId},Customer__c=${this.recordId}`
            }
        });
    }
}