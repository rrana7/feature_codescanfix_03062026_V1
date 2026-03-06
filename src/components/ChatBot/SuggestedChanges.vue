<template>
<v-card variant="outlined" class="mt-3" :class="isLightTheme ? 'suggested-changes-light' : 'suggested-changes-dark'">
    <v-card-title class="py-2">
        <v-icon class="mr-2" size="small">mdi-wrench</v-icon>
        Suggested Changes
    </v-card-title>

    <v-card-text>
        <!-- Breakdown Steps -->
        <v-card v-if="breakdownSteps && breakdownSteps.length > 0" variant="outlined" class="mt-3 mb-3" :class="isLightTheme ? 'breakdown-light' : 'breakdown-dark'">
            <v-card-title class="py-2">
                <v-icon class="mr-2" size="small">mdi-format-list-numbered</v-icon>
                Implementation Breakdown
            </v-card-title>
            <v-card-text class="py-2">
                <ul class="breakdown-list">
                    <li v-for="step in breakdownSteps" :key="step.stepNumber" class="mb-2">
                        <strong>Step {{ step.stepNumber }}:</strong> {{ step.description }}
                    </li>
                </ul>
            </v-card-text>
        </v-card>

        <!-- Individual Changes -->
        <div v-for="(change, changeIndex) in groupedChanges" :key="changeIndex" class="mb-3">
            <ChangeCard :change="change" :isLightTheme="isLightTheme" :showActionButtons="groupedChanges.length > 1 && !change.status && !allChangesProcessed" @accept="handleAcceptChange(changeIndex)" @decline="handleDeclineChange(changeIndex)" />
        </div>

        <!-- Action buttons logic: Individual for single changes, bulk for multiple changes -->
        <div v-if="!allChangesProcessed">
            <!-- Single change - show individual buttons only -->
            <div v-if="groupedChanges.length === 1 && !groupedChanges[0].status" class="d-flex justify-end mt-4">
                <v-btn variant="outlined" class="mr-2 action-btn" @click="handleDeclineChange(0)" :disabled="groupedChanges[0].isProcessing">
                    <v-icon class="mr-1">mdi-close</v-icon>
                    Decline
                </v-btn>
                <v-btn :color="primaryColor" variant="elevated" class="action-btn" @click="handleAcceptChange(0)" :loading="groupedChanges[0].isProcessing">
                    <v-icon class="mr-1">mdi-check</v-icon>
                    Accept
                </v-btn>
            </div>

            <!-- Multiple changes - show bulk action buttons only if there are unprocessed changes -->
            <div v-else-if="groupedChanges.length > 1 && hasUnprocessedChanges" class="d-flex justify-end mt-4">
                <v-btn variant="outlined" class="mr-2 action-btn" @click="$emit('declineAll')" :disabled="isProcessingBulk">
                    Decline All
                </v-btn>
                <v-btn :color="primaryColor" variant="elevated" class="action-btn" @click="$emit('acceptAll')" :loading="isProcessingBulk">
                    Accept All
                </v-btn>
            </div>
        </div>

        <!-- Summary when all changes processed -->
        <div v-else-if="allChangesProcessed" class="text-center mt-4">
            <v-chip :color="processedChangesColor" class="ma-1">
                <v-icon left size="small">{{ processedChangesIcon }}</v-icon>
                {{ processedChangesSummary }}
            </v-chip>
        </div>
    </v-card-text>
</v-card>
</template>

<script>
import ChangeCard from './ChangeCard.vue';
import { isAutoHandledProperty } from '@/js/dataFlowFunctions';

export default {
    name: "SuggestedChanges",
    components: {
        ChangeCard
    },
    props: {
        changes: {
            type: Array,
            required: true
        },
        breakdownSteps: {
            type: Array,
            default: () => []
        },
        groupStatuses: {
            type: Object,
            default: () => ({})
        },
        edges: {
            type: Array,
            default: () => []
        },
        allChangesProcessed: {
            type: Boolean,
            default: false
        },
        isProcessingBulk: {
            type: Boolean,
            default: false
        },
        groupedChanges: {
            type: Array,
            required: true
        },
        isLightTheme: {
            type: Boolean,
            default: true
        }
    },
    emits: ['acceptChange', 'declineChange', 'acceptAll', 'declineAll'],
    computed: {
        primaryColor() {
            return this.isLightTheme ? '#1867C0' : '#747070ff';
        },
        hasUnprocessedChanges() {
            return this.groupedChanges.some(change => !change.status);
        },
        visibleChanges() {
            // Filter out auto-handled properties to match the user-visible changes
            return this.changes.filter(c => !isAutoHandledProperty(c.property));
        },
        processedChangesColor() {
            const acceptedCount = this.visibleChanges.filter(c => c.status === 'accepted').length;
            const declinedCount = this.visibleChanges.filter(c => c.status === 'declined').length;

            if (acceptedCount > 0 && declinedCount === 0) return 'success';
            if (declinedCount > 0 && acceptedCount === 0) return 'error';
            if (acceptedCount > 0 && declinedCount > 0) return 'warning';
            return 'grey';
        },
        processedChangesIcon() {
            const acceptedCount = this.visibleChanges.filter(c => c.status === 'accepted').length;
            const declinedCount = this.visibleChanges.filter(c => c.status === 'declined').length;

            if (acceptedCount > 0 && declinedCount === 0) return 'mdi-check-circle';
            if (declinedCount > 0 && acceptedCount === 0) return 'mdi-close-circle';
            if (acceptedCount > 0 && declinedCount > 0) return 'mdi-alert-circle';
            return 'mdi-information';
        },
        processedChangesSummary() {
            const acceptedCount = this.visibleChanges.filter(c => c.status === 'accepted').length;
            const declinedCount = this.visibleChanges.filter(c => c.status === 'declined').length;
            const total = this.visibleChanges.length;

            if (acceptedCount === total) {
                return `All ${total} change${total !== 1 ? 's' : ''} applied`;
            } else if (declinedCount === total) {
                return `All ${total} change${total !== 1 ? 's' : ''} declined`;
            } else if (acceptedCount > 0 && declinedCount > 0) {
                return `${acceptedCount} applied, ${declinedCount} declined`;
            } else {
                return `${acceptedCount} of ${total} applied`;
            }
        }
    },
    methods: {
        handleAcceptChange(changeIndex) {
            const change = this.groupedChanges[changeIndex];
            if (change.isGrouped) {
                this.$emit('acceptChange', {
                    changeIndex,
                    isGrouped: true
                });
            } else {
                this.$emit('acceptChange', {
                    changeIndex,
                    isGrouped: false
                });
            }
        },
        handleDeclineChange(changeIndex) {
            const change = this.groupedChanges[changeIndex];
            if (change.isGrouped) {
                this.$emit('declineChange', {
                    changeIndex,
                    isGrouped: true
                });
            } else {
                this.$emit('declineChange', {
                    changeIndex,
                    isGrouped: false
                });
            }
        }
    }
};
</script>

<style lang="scss" scoped>
.suggested-changes-light {
    border: 1px solid #e0e0e0 !important;
    border-radius: 8px !important;
    font-size: 0.875rem;
    color: #424242;

    .v-card-title {
        font-size: 0.875rem;
        color: #424242;
    }
}

.suggested-changes-dark {
    border: 1px solid #e0e0e0 !important;
    border-radius: 8px !important;
    font-size: 0.875rem;
    color: #ffffff;

    .v-card-title {
        font-size: 0.875rem;
        color: #ffffff;
    }
}

.breakdown-light {
    border: 1px solid #e0e0e0 !important;
    border-radius: 8px !important;
    font-size: 0.875rem;
    color: #424242;

    .v-card-title {
        font-size: 0.875rem;
        color: #424242;
    }
}

.breakdown-dark {
    border: 1px solid #e0e0e0 !important;
    border-radius: 8px !important;
    font-size: 0.875rem;
    color: #ffffff;

    .v-card-title {
        font-size: 0.875rem;
        color: #ffffff;
    }
}

.breakdown-light .breakdown-list {
    list-style: none;
    padding-left: 0;
    font-size: 0.875rem;
    color: #424242;

    li {
        padding-left: 1.5rem;
        position: relative;

        &:before {
            content: "→";
            position: absolute;
            left: 0;
            color: #616161;
            font-weight: bold;
        }
    }
}

.breakdown-dark .breakdown-list {
    list-style: none;
    padding-left: 0;
    font-size: 0.875rem;
    color: #ffffff;

    li {
        padding-left: 1.5rem;
        position: relative;

        &:before {
            content: "→";
            position: absolute;
            left: 0;
            color: #bdbdbd;
            font-weight: bold;
        }
    }
}

.action-btn {
    font-size: 0.875rem !important;
    text-transform: none;
}

.action-btn.v-btn--variant-outlined {
    border: 1px solid #e0e0e0 !important;
}

.suggested-changes-dark .action-btn.v-btn--variant-outlined,
.breakdown-dark .action-btn.v-btn--variant-outlined {
    border-color: #e0e0e0 !important;
}
</style>
