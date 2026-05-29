import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin }             from 'lightning/navigation';
import { refreshApex }                 from '@salesforce/apex';
import { loadScript }                  from 'lightning/platformResourceLoader';
import CHARTJS                         from '@salesforce/resourceUrl/ChartJS';

import getCustomerSummary   from '@salesforce/apex/Customer360Controller.getCustomerSummary';
import getBankingProducts   from '@salesforce/apex/Customer360Controller.getBankingProducts';
import getInsurancePolicies from '@salesforce/apex/Customer360Controller.getInsurancePolicies';
import getRecentClaims      from '@salesforce/apex/Customer360Controller.getRecentClaims';
import getPaymentTrend      from '@salesforce/apex/Customer360Controller.getPaymentTrend';
import getRecommendations   from '@salesforce/apex/CrossSellEngine.getRecommendations';

const CURRENCY = new Intl.NumberFormat('az-AZ', { style: 'currency', currency: 'AZN' });

const CATEGORY_ICONS = {
    'Life':     'standard:household',
    'Health':   'standard:medicine',
    'Property': 'standard:home',
    'Auto':     'standard:vehicle'
};

const BANKING_COLUMNS = [
    { label: 'Product',  fieldName: 'Name',                    type: 'text' },
    { label: 'Type',     fieldName: 'Product_Type__c',          type: 'text' },
    { label: 'Amount',   fieldName: 'Amount__c',                type: 'currency', typeAttributes: { currencyCode: 'AZN' } },
    { label: 'Status',   fieldName: 'Status__c',                type: 'text' },
    { label: 'Monthly',  fieldName: 'Active_Closed_Default__c', type: 'currency', typeAttributes: { currencyCode: 'AZN' } },
    { type: 'action', typeAttributes: { rowActions: [{ label: 'View Details', name: 'view_details' }] } }
];

export default class Customer360Dashboard extends NavigationMixin(LightningElement) {

    @api recordId;

    summary;
    bankingProducts = [];
    policies        = [];
    recommendations = [];
    recentClaims    = [];
    paymentTrend    = [];
    chartInitialized = false;
    showQuoteModal  = false;
    selectedProduct;
    selectedCoverage;

    _wiredSummary;
    _wiredPolicies;
    _wiredClaims;

    bankingColumns = BANKING_COLUMNS;

    @wire(getCustomerSummary, { customerId: '$recordId' })
    wiredSummary(result) {
        this._wiredSummary = result;
        if (result.data) {
            this.summary = result.data;
        }
    }

    @wire(getBankingProducts, { customerId: '$recordId' })
    wiredBanking({ data }) {
        if (data) {
            this.bankingProducts = data.map(bp => ({
                ...bp,
                statusCellClass: bp.Status__c === 'Active' ? 'slds-text-color_success' : 'slds-text-color_weak'
            }));
        }
    }

    @wire(getInsurancePolicies, { customerId: '$recordId' })
    wiredPolicies(result) {
        this._wiredPolicies = result;
        if (result.data) {
            this.policies = result.data.map(pw => ({
                ...pw,
                categoryIcon:      CATEGORY_ICONS[pw.policy.Product_Category__c] || 'standard:default',
                formattedCoverage: CURRENCY.format(pw.policy.Coverage_Amount__c || 0),
                formattedPremium:  CURRENCY.format(pw.policy.Monthly_Premium__c || 0),
                formattedExpiry:   pw.policy.Expiry_Date__c,
                lossRatioLabel:    `${pw.lossRatio}% — ${pw.lossRatioStatus}`,
                lossRatioClass:    pw.lossRatioStatus === 'High'   ? 'slds-badge_error' :
                                   pw.lossRatioStatus === 'Medium' ? 'slds-badge_warning' :
                                                                     'slds-badge_success',
                cardClass: 'policy-card slds-box slds-box_x-small slds-theme_default'
            }));
        }
    }

    @wire(getRecentClaims, { customerId: '$recordId' })
    wiredClaims(result) {
        this._wiredClaims = result;
        if (result.data) {
            this.recentClaims = result.data.map(c => ({
                ...c,
                formattedClaimed:  CURRENCY.format(c.Claimed_Amount__c || 0),
                formattedApproved: c.Approved_Amount__c != null ? CURRENCY.format(c.Approved_Amount__c) : '—',
                formattedDate:     c.Incident_Date__c,
                statusClass:       this._claimStatusClass(c.Status__c)
            }));
        }
    }

    @wire(getPaymentTrend, { customerId: '$recordId' })
    wiredPaymentTrend({ data }) {
        if (data) {
            this.paymentTrend = data;
            if (this.chartInitialized) {
                this._updateChart();
            }
        }
    }

    connectedCallback() {
        this._loadRecommendations();
    }

    async _loadRecommendations() {
        try {
            const recs = await getRecommendations({ customerId: this.recordId });
            this.recommendations = recs.map(r => ({
                ...r,
                formattedPremium: CURRENCY.format(r.Estimated_Premium__c || 0),
                priorityClass:    r.Priority__c === 'High'   ? 'slds-badge_error' :
                                  r.Priority__c === 'Medium' ? 'slds-badge_warning' :
                                                               'slds-badge_inverse'
            }));
        } catch (e) {
            console.error('CrossSellEngine error:', e);
        }
    }

    renderedCallback() {
        if (this.chartInitialized) return;
        loadScript(this, CHARTJS)
            .then(() => {
                this.chartInitialized = true;
                this._initChart();
            })
            .catch(e => console.error('Chart.js load error:', e));
    }

    _initChart() {
        const canvas = this.template.querySelector('canvas.payment-chart');
        if (!canvas || !this.paymentTrend.length) return;
        const ctx = canvas.getContext('2d');
        this._chart = new window.Chart(ctx, {
            type: 'bar',
            data: {
                labels:   this.paymentTrend.map(t => t.monthLabel),
                datasets: [
                    { label: 'Paid',    data: this.paymentTrend.map(t => t.paidAmount),    backgroundColor: '#2E844A', borderRadius: 4 },
                    { label: 'Overdue', data: this.paymentTrend.map(t => t.overdueAmount), backgroundColor: '#C23934', borderRadius: 4 }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'top' },
                    tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${CURRENCY.format(ctx.parsed.y)}` } }
                },
                scales: { y: { beginAtZero: true, ticks: { callback: v => CURRENCY.format(v) } } }
            }
        });
    }

    _updateChart() {
        if (!this._chart) return;
        this._chart.data.labels           = this.paymentTrend.map(t => t.monthLabel);
        this._chart.data.datasets[0].data = this.paymentTrend.map(t => t.paidAmount);
        this._chart.data.datasets[1].data = this.paymentTrend.map(t => t.overdueAmount);
        this._chart.update();
    }

    handlePolicyClick(event) {
        const policyId = event.currentTarget.dataset.id;
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: { recordId: policyId, objectApiName: 'Policy__c', actionName: 'view' }
        });
    }

    handleClaimClick(event) {
        const claimId = event.currentTarget.dataset.id;
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: { recordId: claimId, objectApiName: 'Claim__c', actionName: 'view' }
        });
    }

    handleBankingRowAction(event) {
        if (event.detail.action.name === 'view_details') {
            const row = event.detail.row;
            this[NavigationMixin.Navigate]({
                type: 'standard__recordPage',
                attributes: { recordId: row.Id, objectApiName: 'Bank_Product__c', actionName: 'view' }
            });
        }
    }

    handleCreateQuote(event) {
        this.selectedProduct  = event.target.dataset.product;
        this.selectedCoverage = event.target.dataset.coverage;
        this.showQuoteModal   = true;
    }

    closeQuoteModal() {
        this.showQuoteModal = false;
    }

    @api
    async refreshData() {
        await Promise.all([
            refreshApex(this._wiredSummary),
            refreshApex(this._wiredPolicies),
            refreshApex(this._wiredClaims)
        ]);
        this._loadRecommendations();
    }

    get isLoading()          { return !this.summary; }
    get isDataReady()        { return !!this.summary; }
    get hasBankingProducts() { return this.bankingProducts.length > 0; }
    get hasPolicies()        { return this.policies.length > 0; }
    get hasRecommendations() { return this.recommendations.length > 0; }
    get hasRecentClaims()    { return this.recentClaims.length > 0; }
    get formattedCoverage()  { return CURRENCY.format(this.summary?.totalCoverage || 0); }
    get formattedPremiums()  { return CURRENCY.format(this.summary?.totalPremiumsPaid || 0); }
    get penetrationLabel()   { return `${this.summary?.insurancePenetration || 0}%`; }

    get riskBadgeClass() {
        const r = this.summary?.riskRating;
        if (r === 'High')   return 'slds-badge_error';
        if (r === 'Medium') return 'slds-badge_warning';
        return 'slds-badge_success';
    }

    get penetrationBadgeClass() {
        const p = this.summary?.insurancePenetration || 0;
        if (p >= 70) return 'slds-badge_success';
        if (p >= 40) return 'slds-badge_warning';
        return 'slds-badge_error';
    }

    _claimStatusClass(status) {
        const map = {
            'Submitted':           'slds-badge_inverse',
            'Under Investigation': 'slds-badge_warning',
            'Approved':            'slds-badge_success',
            'Denied':              'slds-badge_error',
            'Payout':              'slds-badge_success',
            'Appealed':            'slds-badge_warning'
        };
        return map[status] || 'slds-badge_inverse';
}

    get initials() {
        const f = this.summary?.firstName || '';
        const l = this.summary?.lastName  || '';
        return (f.charAt(0) + l.charAt(0)).toUpperCase() || '??';
    }
}