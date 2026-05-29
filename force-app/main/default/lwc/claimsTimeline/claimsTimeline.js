import { LightningElement, api, wire, track } from 'lwc';
import { ShowToastEvent }  from 'lightning/platformShowToastEvent';
import { refreshApex }     from '@salesforce/apex';
import { NavigationMixin } from 'lightning/navigation';

import getClaimTimeline  from '@salesforce/apex/ClaimProcessorService.getClaimTimeline';
import getClaimDocuments from '@salesforce/apex/ClaimProcessorService.getClaimDocuments';
import approveClaim      from '@salesforce/apex/ClaimProcessorService.approveClaim';
import denyClaim         from '@salesforce/apex/ClaimProcessorService.denyClaim';
import requestMoreInfo   from '@salesforce/apex/ClaimProcessorService.requestMoreInfo';
import fileAppeal        from '@salesforce/apex/ClaimProcessorService.fileAppeal';

const CURRENCY = new Intl.NumberFormat('az-AZ', { style: 'currency', currency: 'AZN' });

const STEPS = [
    { key: 'Submitted',           label: 'Submitted',          icon: 'utility:upload'  },
    { key: 'Under Investigation', label: 'Under Investigation', icon: 'utility:search'  },
    { key: 'Approved',            label: 'Decision',            icon: 'utility:check'   },
    { key: 'Payout',              label: 'Payout',              icon: 'utility:money'   }
];

const STATUS_ORDER = ['Submitted', 'Under Investigation', 'Approved', 'Denied', 'Paid', 'Appealed'];

const DOC_TYPE_OPTIONS = [
    { label: 'Police Report',      value: 'Police Report'      },
    { label: 'Medical Records',    value: 'Medical Records'    },
    { label: 'Photos',             value: 'Photos'             },
    { label: 'Repair Estimate',    value: 'Repair Estimate'    },
    { label: 'Identity Document',  value: 'Identity Document'  },
    { label: 'Other',              value: 'Other'              }
];

const PAYMENT_METHOD_OPTIONS = [
    { label: 'Bank Transfer', value: 'Bank Transfer' },
    { label: 'Cash',          value: 'Cash'          },
    { label: 'Cheque',        value: 'Cheque'        }
];

export default class ClaimsTimeline extends NavigationMixin(LightningElement) {

    @api recordId;

    @track claim                 = null;
    @track history               = [];
    @track documents             = [];
    @track expandedStep          = null;
    @track showApproveModal      = false;
    @track showDenyModal         = false;
    @track showInfoModal         = false;
    @track approvedAmount        = 0;
    @track deductible            = 0;
    @track approveReason         = '';
    @track paymentMethod         = 'Bank Transfer';
    @track estimatedPayoutDate   = '';
    @track denyReason            = '';
    @track includeAppealInfo     = false;
    @track infoMessage           = '';
    @track selectedDocTypes      = [];
    @track isLoading             = false;

    _wiredClaim;
    _wiredDocs;

    docTypeOptions    = DOC_TYPE_OPTIONS;
    paymentOptions    = PAYMENT_METHOD_OPTIONS;

    @wire(getClaimTimeline, { claimId: '$recordId' })
    wiredClaim(result) {
        this._wiredClaim = result;
        if (result.data) {
            this.claim   = result.data;
            this.history = result.data.history || [];
        } else if (result.error) {
            console.error(result.error);
        }
    }

    @wire(getClaimDocuments, { claimId: '$recordId' })
    wiredDocs(result) {
        this._wiredDocs = result;
        if (result.data) {
            this.documents = result.data;
        } else if (result.error) {
            console.error(result.error);
        }
    }

    get steps() {
        if (!this.claim) return [];
        const currentStatus = this.claim.status;
        const currentIndex  = STATUS_ORDER.indexOf(currentStatus);

        return STEPS.map((step, index) => {
            const isDenied         = currentStatus === 'Denied' && step.key === 'Approved';
            const isComplete       = index < currentIndex;
            const isCurrent        = step.key === currentStatus ||
                                     (currentStatus === 'Denied' && step.key === 'Approved');
            const isActionRequired = step.key === 'Under Investigation' &&
                                     currentStatus === 'Under Investigation';

            let stepDate = '—';
            let stepUser = '—';

            if (step.key === 'Submitted') {
                stepDate = this._formatDate(this.claim.createdDate);
                stepUser = this.claim.assignedUser || '—';
            } else {
                const historyEntry = this.history.find(h => h.newValue === step.key);
                if (historyEntry) {
                    stepDate = this._formatDate(historyEntry.changedDate);
                    stepUser = historyEntry.changedBy;
                }
            }

            return {
                ...step,
                label:          isDenied ? 'Denied' : step.label,
                isComplete,
                isCurrent,
                isActionRequired,
                isPending:      !isComplete && !isCurrent,
                isExpanded:     this.expandedStep === step.key,
                stepDate,
                stepUser,
                stepClass:      isCurrent && isActionRequired
                    ? 'timeline-step timeline-step_action'
                    : isCurrent   ? 'timeline-step timeline-step_current'
                    : isComplete  ? 'timeline-step timeline-step_complete'
                    :               'timeline-step timeline-step_pending'
            };
        });
    }

    get docGroups() {
        if (!this.documents.length) return [];
        const groups = {};
        this.documents.forEach(doc => {
            const type = doc.docType || 'Other';
            if (!groups[type]) groups[type] = { type, docs: [] };
            groups[type].docs.push(doc);
        });
        return Object.values(groups);
    }

    get hasDocs()           { return this.documents.length > 0;                                       }
    get claimStatus()       { return this.claim?.status;                                              }
    get customerName()      { return this.claim?.customerName;                                        }
    get claimedAmount()     { return CURRENCY.format(this.claim?.claimedAmount   || 0);               }
    get approvedAmountFmt() { return CURRENCY.format(this.claim?.approvedAmount  || 0);               }
    get deductibleFmt()     { return CURRENCY.format(this.claim?.deductible      || 0);               }
    get netPayoutFmt()      { return CURRENCY.format(this.claim?.netPayout       || 0);               }
    get decisionReason()    { return this.claim?.decisionReason;                                      }
    get processingDays()    { return this.claim?.processingDays;                                      }
    get assignedUser()      { return this.claim?.assignedUser;                                        }
    get incidentDate()      { return this.claim?.incidentDate;                                        }
    get incidentType()      { return this.claim?.incidentType;                                        }
    get paymentMethodVal()  { return this.claim?.paymentMethod || '—';                                }
    get estimatedDate()     { return this.claim?.estimatedPayoutDate || '—';                          }

    get showAdjusterPanel() { return !['Approved', 'Denied', 'Paid', 'Appealed'].includes(this.claimStatus); }
    get showPayoutCard()    { return this.claimStatus === 'Approved' || this.claimStatus === 'Paid';          }
    get showAppealSection() { return this.claimStatus === 'Denied';                                          }
    get showAppealed()      { return this.claimStatus === 'Appealed';                                        }

    get statusBadgeClass() {
        const map = {
            'Submitted':           'status-badge status-badge_pending',
            'Under Investigation': 'status-badge status-badge_warning',
            'Approved':            'status-badge status-badge_success',
            'Denied':              'status-badge status-badge_error',
            'Paid':                'status-badge status-badge_success',
            'Appealed':            'status-badge status-badge_warning'
        };
        return map[this.claimStatus] || 'status-badge';
    }

    handleStepClick(event) {
        const key = event.currentTarget.dataset.key;
        this.expandedStep = this.expandedStep === key ? null : key;
    }

    handleDocClick(event) {
        const docId = event.currentTarget.dataset.id;
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: {
                recordId:      docId,
                objectApiName: 'Claim_Document__c',
                actionName:    'view'
            }
        });
    }

    handleApproveClick()  { this.showApproveModal = true;  }
    handleDenyClick()     { this.showDenyModal    = true;  }
    handleInfoClick()     { this.showInfoModal    = true;  }
    closeApproveModal()   { this.showApproveModal = false; }
    closeDenyModal()      { this.showDenyModal    = false; }
    closeInfoModal()      { this.showInfoModal    = false; }

    handleApprovedAmountChange(event)  { this.approvedAmount      = event.target.value; }
    handleDeductibleChange(event)      { this.deductible          = event.target.value; }
    handleApproveReasonChange(event)   { this.approveReason       = event.target.value; }
    handlePaymentMethodChange(event)   { this.paymentMethod       = event.target.value; }
    handleEstimatedDateChange(event)   { this.estimatedPayoutDate = event.target.value; }
    handleDenyReasonChange(event)      { this.denyReason          = event.target.value; }
    handleAppealInfoChange(event)      { this.includeAppealInfo   = event.target.checked; }
    handleInfoMessageChange(event)     { this.infoMessage         = event.target.value; }

    handleDocTypeChange(event) {
        const value   = event.target.dataset.value;
        const checked = event.target.checked;
        if (checked) {
            this.selectedDocTypes = [...this.selectedDocTypes, value];
        } else {
            this.selectedDocTypes = this.selectedDocTypes.filter(t => t !== value);
        }
    }

    handleApproveSubmit() {
        this.isLoading = true;
        approveClaim({
            claimId:             this.recordId,
            approvedAmount:      this.approvedAmount,
            deductible:          this.deductible,
            reason:              this.approveReason,
            paymentMethod:       this.paymentMethod,
            estimatedPayoutDate: this.estimatedPayoutDate || null
        })
        .then(() => {
            this.isLoading        = false;
            this.showApproveModal = false;
            this._toast('Claim Approved!', 'The claim has been approved.', 'success');
            return refreshApex(this._wiredClaim);
        })
        .catch(error => {
            this.isLoading = false;
            this._toast('Error', error.body?.message || 'Failed to approve.', 'error');
        });
    }

    handleDenySubmit() {
        if (!this.denyReason) {
            this._toast('Validation Error', 'Please provide a reason for denial.', 'error');
            return;
        }
        this.isLoading = true;
        denyClaim({ claimId: this.recordId, denyReason: this.denyReason })
        .then(() => {
            this.isLoading     = false;
            this.showDenyModal = false;
            this._toast('Claim Denied', 'The claim has been denied.', 'warning');
            return refreshApex(this._wiredClaim);
        })
        .catch(error => {
            this.isLoading = false;
            this._toast('Error', error.body?.message || 'Failed to deny.', 'error');
        });
    }

    handleInfoSubmit() {
        this.isLoading = true;
        requestMoreInfo({
            claimId:       this.recordId,
            message:       this.infoMessage,
            documentTypes: this.selectedDocTypes.join(', ')
        })
        .then(() => {
            this.isLoading     = false;
            this.showInfoModal = false;
            this._toast('Request Sent', 'Additional information requested.', 'success');
            return refreshApex(this._wiredClaim);
        })
        .catch(error => {
            this.isLoading = false;
            this._toast('Error', error.body?.message || 'Failed to send request.', 'error');
        });
    }

    handleAppeal() {
        this.isLoading = true;
        fileAppeal({ claimId: this.recordId })
        .then(() => {
            this.isLoading = false;
            this._toast('Appeal Filed', 'Your appeal has been submitted.', 'success');
            return refreshApex(this._wiredClaim);
        })
        .catch(error => {
            this.isLoading = false;
            this._toast('Error', error.body?.message || 'Failed to file appeal.', 'error');
        });
    }

    _toast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    _formatDate(dateString) {
        if (!dateString) return '—';
        return new Date(dateString).toLocaleDateString('az-AZ');
    }
}