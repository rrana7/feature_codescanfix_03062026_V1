<template>
<v-list>
    <!-- Core Node Properties -->
    <DataFlowCoreProperties />
    
    <!-- Supplemental Node Properties -->
    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Join Type <span class="text-red">*</span>
            <v-tooltip text="Select join type. Cross Join produces a Cartesian product of both tables (no join keys needed).">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-select label="" v-model="nodeProps.joinType" :items="allowableJoinTypes" variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>
    
    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Left Input <span class="text-red">*</span></v-list-item-title>
        <v-select label="" v-model="nodeProps.leftInput" :items="nodeInputs" item-title="title" item-value="value" return-object variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>
    
    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Right Input <span class="text-red">*</span></v-list-item-title>
        <v-select label="" v-model="nodeProps.rightInput" :items="nodeInputs" item-title="title" item-value="value" return-object variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>
    
    <v-list-item class="pa-2 mb-2" v-if="nodeProps.joinType !== 'cross'">
        <v-list-item-title class="mb-2">Join Keys <span class="text-red">*</span>
            <v-tooltip text="Define one or more column pairs to join on. Left and right column names can differ.">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
        </v-list-item-title>

        <!-- Join Key Pairs -->
        <div v-for="(keyPair, index) in joinKeyPairs" :key="index" class="d-flex align-center mb-2" style="gap: 8px;">
            <v-text-field label="Left Column" v-model="keyPair.left" variant="outlined" @input="filterJoinKeyField($event, index, 'left')" hide-details density="comfortable" style="flex: 1;"></v-text-field>
            <v-text-field label="Right Column" v-model="keyPair.right" variant="outlined" @input="filterJoinKeyField($event, index, 'right')" hide-details density="comfortable" style="flex: 1;"></v-text-field>
            <v-btn icon size="small" variant="text" @click="removeJoinKey(index)" :disabled="joinKeyPairs.length <= 1">
                <v-icon>mdi-close-circle-outline</v-icon>
            </v-btn>
        </div>
        <v-btn variant="tonal" size="small" prepend-icon="mdi-plus" @click="addJoinKey" class="mt-1">Add Join Key</v-btn>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="shouldShowField('cacheDF')">
        <v-list-item-title class="mb-2">Cache DataFrame
            <v-tooltip text="Cache the data frame in memory for faster subsequent access">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-checkbox v-model="nodeProps.cacheDF" label="Enable DataFrame Caching" hide-details density="comfortable"></v-checkbox>
    </v-list-item>
</v-list>
</template>

<script>
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';
import optionalFieldsMixin from '@/mixins/optionalFieldsMixin';
import { updateNodeData, findNodePropValue } from '@/js/dataFlowFunctions';

// Import select statement options
import allowableJoinTypes from '@/data/allowableJoinTypes.json';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { filterInputValue, validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';

export default {
    name: 'DataFlowMergeProperties',
    mixins: [optionalFieldsMixin],
    components: {
        DataFlowCoreProperties
    },
    data() {
        return {
            allowableJoinTypes,
            allowableCacheDFOptions: [
                { title: "None", value: null },
                { title: "Yes", value: true },
                { title: "No", value: false }
            ],
            requiredFields: ["alias", "joinType", "leftInput", "rightInput"],
            joinKeyPairs: []
        };
    },
    created() {
        // Initialize joinKeyPairs from nodeProps.joinKey (backward compatible)
        this.joinKeyPairs = this.normalizeJoinKey(this.nodeProps.joinKey);
    },
    methods: {
        // Implement abstract methods from mixin
        getNodeType() {
            return 'data-merge';
        },
        
        getValidFields() {
            return ['cacheDF'];
        },
        /**
         * Normalizes any legacy joinKey format into an array of {left, right} pairs.
         * Handles: null/undefined, string, {left, right} object, or array.
         */
        normalizeJoinKey(joinKey) {
            if (!joinKey) return [{ left: '', right: '' }];
            if (typeof joinKey === 'string') return [{ left: joinKey, right: joinKey }];
            if (Array.isArray(joinKey)) {
                if (joinKey.length === 0) return [{ left: '', right: '' }];
                return joinKey.map(k => {
                    if (typeof k === 'string') return { left: k, right: k };
                    return { left: k.left || k.leftKey || '', right: k.right || k.rightKey || '' };
                });
            }
            if (typeof joinKey === 'object') {
                return [{ left: joinKey.left || joinKey.leftKey || '', right: joinKey.right || joinKey.rightKey || '' }];
            }
            return [{ left: '', right: '' }];
        },
        addJoinKey() {
            this.joinKeyPairs.push({ left: '', right: '' });
        },
        removeJoinKey(index) {
            if (this.joinKeyPairs.length > 1) {
                this.joinKeyPairs.splice(index, 1);
            }
        },
        filterJoinKeyField(event, index, side) {
            const newValue = event.target.value;
            this.joinKeyPairs[index][side] = validateInputField('joinKey', newValue);
        },
        saveNodeProperties() {
            // Check for all required field values (except joinKey which is validated separately)
            const np = this.nodeProps;
            for (const rf of this.requiredFields) {
                if (rf === 'joinKey') continue; // Validate joinKey separately
                if (!np[rf] || (Array.isArray(np[rf]) && np[rf].length == 0)) {
                    return { success: false, err: 'Must enter a value for all required fields.' };
                }
            }

            // Validate join key pairs (not required for cross join)
            if (np.joinType !== 'cross') {
                const validPairs = this.joinKeyPairs.filter(k => k.left && k.right);
                if (validPairs.length === 0) {
                    return { success: false, err: 'Must define at least one join key pair with both left and right columns.' };
                }

                // Check for duplicate join key pairs
                const pairStrings = validPairs.map(k => `${k.left.trim().toLowerCase()}|${k.right.trim().toLowerCase()}`);
                const uniquePairs = new Set(pairStrings);
                if (uniquePairs.size !== pairStrings.length) {
                    return { success: false, err: 'Duplicate join key pairs are not allowed.' };
                }

                // Save join key pairs to node props
                np.joinKey = validPairs.map(k => ({ left: k.left.trim(), right: k.right.trim() }));
            } else {
                // Cross join - no join keys needed
                np.joinKey = [];
            }

            // Unwrap leftInput/rightInput — v-select with return-object may wrap as {title, value}
            const leftInputRaw = np.leftInput;
            const rightInputRaw = np.rightInput;
            const leftVal = leftInputRaw?.value || leftInputRaw;
            const rightVal = rightInputRaw?.value || rightInputRaw;

            // Confirm user did not put same left and right sides
            const leftId = leftVal?.id || leftVal;
            const rightId = rightVal?.id || rightVal;
            if (leftId === rightId) {
                return { success: false, err: `Left and right inputs cannot be the same.` };
            }

            // Check if output name is unique
            if (findNodePropValue(this.nodeId, 'alias', this.nodeProps.alias)) {
                return { success: false, err: `Output name "${ this.nodeProps.alias }" already used for another node.` };
            }

            // Normalize leftInput/rightInput to {id, alias, type} before saving
            np.leftInput = leftVal;
            np.rightInput = rightVal;

            // Save data to Vue Flow node properties
            np.validated = true;
            const nodeId = this.nodeId;
            const nodeData = { props: np };
            updateNodeData(nodeId, nodeData);
            
            return { success: true };
        },
        filterOutputName(event) {
            const pattern = 'a-z0-9_';
            const newValue = event.target.value;
            this.nodeProps.alias = filterInputValue(newValue, pattern);
        },
        filterTextField(event, inputName) {
            const newValue = event.target.value;
            this.nodeProps[inputName] = validateInputField(inputName, newValue);
        }
    },
    computed: {
        nodeId() {
            return this.$store.getters.getSelectedNodeId;
        },
        nodeProps() {
            return this.$store.getters.getSelectedNodeProps;
        },
        nodeInputs() {
            return this.$store.getters.getSelectedNodeInputs;
        },
        fieldTooltips() {
            return getFieldTooltips(this.$store);
        }
    }
}
</script>