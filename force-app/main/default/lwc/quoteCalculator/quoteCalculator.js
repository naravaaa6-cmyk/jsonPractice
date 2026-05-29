import { LightningElement, api, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import calculatePremium from '@salesforce/apex/PremiumCalculatorService.calculatePremium';
import createQuote      from '@salesforce/apex/PremiumCalculatorService.createQuote';

const CATEGORY_OPTIONS = [
    { label: 'Life',     value: 'Life',     icon: 'standard:household'             },
    { label: 'Health',   value: 'Health',   icon: 'standard:person_account'        },
    { label: 'Property', value: 'Property', icon: 'standard:home'                  },
    { label: 'Auto',     value: 'Auto',     icon: 'standard:maintenance_work_rule' }
];

export default class QuoteCalculator extends LightningElement {

    @api customerId;
    @api productCategory;
    @api coverageAmount = 10000;

    @track selectedCategory = 'Life';
    @track coverage         = 10000;
    @track termYears        = 5;
    @track customerAge      = 30;
    @track propertyAddress  = '';
    @track vehicleYear      = '';
    @track vehicleMake      = '';
    @track vehicleModel     = '';
    @track premiumResult    = null;
    @track isLoading        = false;
    @track scenarios        = [];
    @track showFullSchedule = false;

    debounceTimeout;
    categoryOptions = CATEGORY_OPTIONS;

    connectedCallback() {
        if (this.productCategory) this.selectedCategory = this.productCategory;
        if (this.coverageAmount)  this.coverage = this.coverageAmount;
        this.runCalculation();
    }

    get isLife()      { return this.selectedCategory === 'Life';     }
    get isProperty()  { return this.selectedCategory === 'Property'; }
    get isAuto()      { return this.selectedCategory === 'Auto';     }

    get categories() {
        return CATEGORY_OPTIONS.map(c => ({
            ...c,
            isSelected: c.value === this.selectedCategory,
            cardClass:  c.value === this.selectedCategory
                ? 'category-card category-card_active'
                : 'category-card'
        }));
    }

    get hasResult()      { return !!this.premiumResult;      }
    get canAddScenario() { return this.scenarios.length < 2; }
    get hasScenarios()   { return this.scenarios.length > 0; }
    get toggleLabel()    { return this.showFullSchedule ? 'Show Summary' : 'Show Full Schedule'; }

    get paymentSchedule() {
        if (!this.premiumResult) return [];
        const rows   = [];
        let cumulative = 0;
        const months = this.termYears * 12;
        const limit  = this.showFullSchedule ? months : 6;
        for (let i = 1; i <= Math.min(months, limit); i++) {
            cumulative += Number(this.premiumResult.monthlyPremium);
            rows.push({
                id:         i,
                number:     i,
                amount:     this.premiumResult.monthlyPremium,
                cumulative: cumulative.toFixed(2)
            });
        }
        return rows;
    }

    get scenariosWithHighlight() {
        if (!this.scenarios.length) return [];
        const minPremium = Math.min(...this.scenarios.map(s => Number(s.premiumResult.monthlyPremium)));
        return this.scenarios.map(s => ({
            ...s,
            isLowest:  Number(s.premiumResult.monthlyPremium) === minPremium,
            cardClass: Number(s.premiumResult.monthlyPremium) === minPremium
                ? 'scenario-card scenario-card_best'
                : 'scenario-card'
        }));
    }

    handleCategorySelect(event) {
        this.selectedCategory = event.currentTarget.dataset.value;
        this.debounce();
    }

    handleCoverageChange(event) {
        this.coverage = Number(event.target.value);
        this.debounce();
    }

    handleTermChange(event) {
        this.termYears = Number(event.target.value);
        this.debounce();
    }

    handleAgeChange(event) {
        this.customerAge = Number(event.target.value);
        this.debounce();
    }

    handleAddressChange(event) {
        this.propertyAddress = event.target.value;
        this.debounce();
    }

    handleVehicleYearChange(event) {
        this.vehicleYear = event.target.value;
        this.debounce();
    }

    handleVehicleMakeChange(event) {
        this.vehicleMake = event.target.value;
        this.debounce();
    }

    handleVehicleModelChange(event) {
        this.vehicleModel = event.target.value;
        this.debounce();
    }

    handleToggleSchedule() {
        this.showFullSchedule = !this.showFullSchedule;
    }

    debounce() {
        clearTimeout(this.debounceTimeout);
        this.debounceTimeout = setTimeout(() => this.runCalculation(), 300);
    }

    runCalculation() {
        this.isLoading = true;
        calculatePremium({
            category:       this.selectedCategory,
            coverageAmount: this.coverage,
            termYears:      this.termYears,
            customerAge:    this.customerAge
        })
        .then(result => {
            this.premiumResult = result;
            this.isLoading     = false;
        })
        .catch(error => {
            this.isLoading = false;
            this.dispatchEvent(new ShowToastEvent({
                title:   'Calculation Error',
                message: error.body?.message || 'Failed to calculate premium.',
                variant: 'error'
            }));
        });
    }

    handleAddScenario() {
        if (this.scenarios.length >= 2) return;
        this.scenarios = [...this.scenarios, {
            id:            Date.now(),
            category:      this.selectedCategory,
            coverage:      this.coverage,
            termYears:     this.termYears,
            premiumResult: this.premiumResult
        }];
    }

    handleAcceptQuote() {
        // Валидация
        const inputs = this.template.querySelectorAll('lightning-input');
        let isValid  = true;
        inputs.forEach(input => {
            if (!input.reportValidity()) isValid = false;
        });

        if (!isValid) {
            this.dispatchEvent(new ShowToastEvent({
                title:   'Validation Error',
                message: 'Please fill in all required fields correctly.',
                variant: 'error'
            }));
            return;
        }

        if (!this.premiumResult) {
            this.dispatchEvent(new ShowToastEvent({
                title:   'Error',
                message: 'Please wait for premium calculation to complete.',
                variant: 'error'
            }));
            return;
        }

        this.isLoading = true;
        createQuote({
            category:       this.selectedCategory,
            premiumAmount:  this.premiumResult?.monthlyPremium,
            coverageAmount: this.coverage,
            termYears:      this.termYears,
            customerId:     this.customerId
        })
        .then(quoteName => {
            this.isLoading = false;
            this.dispatchEvent(new ShowToastEvent({
                title:   'Quote Created!',
                message: `Quote ${quoteName} has been created successfully.`,
                variant: 'success'
            }));
        })
        .catch(error => {
            this.isLoading = false;
            this.dispatchEvent(new ShowToastEvent({
                title:   'Error',
                message: error.body?.message || 'Failed to create quote.',
                variant: 'error'
            }));
        });
    }
}