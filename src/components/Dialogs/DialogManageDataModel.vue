<template>
<v-dialog v-model="isDialogOpen">
    <v-card class="pa-4">
        <v-card-title>
            <span class="text-h5">Manage Data Model</span>
        </v-card-title>
        <v-card-subtitle>
            <p>Create a new attribute by clicking plus button, or manage existing attributes in the table.</p>
            <p>Note: please execute the flow before managing the data model.</p>
        </v-card-subtitle>
        <v-card-text class="dt-data-model px-4 pt-4 pb-2">
            <!-- <v-card class="pa-4 ma-0 border-sm form-edit-attribute">
                <v-card-title class="pa-2">Edit Data Model Attribute</v-card-title>
                <v-list>
                    <v-list-item class="pa-2 mb-2">
                        <v-list-item-title class="mb-2">Entity Name <span class="text-red">*</span>
                            <v-tooltip :text="fieldTooltips.entity">
                                <template v-slot:activator="{ props }">
                                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                </template>
                            </v-tooltip>
                        </v-list-item-title>
                        <v-text-field label="" v-model="currentAttribute.entity" @input="filterInputField($event, item, 'entity')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
                    </v-list-item>

                    <v-list-item class="pa-2 mb-2">
                        <v-list-item-title class="mb-2">Attribute Name <span class="text-red">*</span>
                            <v-tooltip :text="fieldTooltips.attribute">
                                <template v-slot:activator="{ props }">
                                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                </template>
                            </v-tooltip>
                        </v-list-item-title>
                        <v-text-field label="" v-model="currentAttribute.attribute" @input="filterInputField($event, item, 'attribute')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
                    </v-list-item>

                    <v-list-item class="pa-2 mb-2">
                        <v-list-item-title class="mb-2">Data Type <span class="text-red">*</span>
                            <v-tooltip :text="fieldTooltips.dataType">
                                <template v-slot:activator="{ props }">
                                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                </template>
                            </v-tooltip>
                        </v-list-item-title>
                        <v-select label="" v-model="currentAttribute.dataType" :items="allowableDataTypes" variant="outlined" hide-details density="comfortable"></v-select>
                    </v-list-item>

                    <v-list-item class="pa-2 mb-2">
                        <v-list-item-title class="mb-2">Data Length
                            <v-tooltip :text="fieldTooltips.dataLength">
                                <template v-slot:activator="{ props }">
                                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                </template>
                            </v-tooltip>
                        </v-list-item-title>
                        <v-text-field label="" v-model="currentAttribute.dataLength" @input="filterInputField($event, item, 'dataLength')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
                    </v-list-item>

                    <v-list-item class="pa-2 mb-2">
                        <v-list-item-title class="mb-2">Data Precision
                            <v-tooltip :text="fieldTooltips.dataPrecision">
                                <template v-slot:activator="{ props }">
                                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                </template>
                            </v-tooltip>
                        </v-list-item-title>
                        <v-text-field label="" v-model="currentAttribute.dataPrecision" @input="filterInputField($event, item, 'dataPrecision')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
                    </v-list-item>                    
                </v-list>
            </v-card> -->
            <!-- <v-text-field v-model="search" label="Search" prepend-inner-icon="mdi-magnify" variant="outlined" hide-details single-line></v-text-field> -->
            <v-row class="ma-0" align="center">
                <v-col>
                    <v-text-field v-model="search" label="Search" prepend-inner-icon="mdi-magnify" variant="outlined" hide-details single-line clearable density="comfortable"></v-text-field>
                </v-col>
                <v-col cols="auto">
                    <v-tooltip text="Add New Attribute">
                        <template v-slot:activator="{ props }">
                            <v-btn class="add-btn" v-bind="props" @click="addNewAttribute" variant="outlined">
                                <v-icon>mdi-plus-circle-outline</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>
                </v-col>
            </v-row>
            <v-card class="pa-4 mb-4 border-sm">
                <v-data-table class="px-2" :headers="dataModelHeaders" :items="dataModel" :search="search" :filter-keys="['entity', 'attribure', 'dataType']" multi-sort density="compact">
                    <template v-slot:item.entity="{ item }">
                        <v-text-field v-model="item.entity" @input="filterInputField($event, item, 'entity')" placeholder="Enter entity name" prepend-inner-icon="mdi-table" hide-details variant="text" density="comfortable"/>
                    </template>
                    <template v-slot:item.attribute="{ item }">
                        <v-text-field v-model="item.attribute"  @input="filterInputField($event, item, 'attribute')" placeholder="Enter attribute name" prepend-inner-icon="mdi-table-column" hide-details variant="text" density="comfortable" />
                    </template>
                    <template v-slot:item.dataType="{ item }">
                        <v-select v-model="item.dataType" :items="allowableDataTypes" :prepend-inner-icon="dataTypeIcons[item.dataType]" hide-details variant="text" density="comfortable"></v-select>
                    </template>
                    <template v-slot:item.dataLength="{ item }">
                        <v-text-field v-if="item.dataType === 'string'" v-model="item.dataLength" @input="filterInputField($event, item, 'dataLength')" placeholder="Enter data length" prepend-inner-icon="mdi-pencil-ruler" hide-details variant="text" density="comfortable" />
                        <v-text-field v-if="item.dataType !== 'string'" placeholder="N/A" disabled hide-details variant="text" prepend-inner-icon="mdi-pencil-ruler" density="comfortable" />
                    </template>
                    <template v-slot:item.dataPrecision="{ item }">
                        <v-text-field v-if="item.dataType === 'numeric'" v-model="item.dataPrecision" @input="filterInputField($event, item, 'dataPrecision')" placeholder="Enter data precision" prepend-inner-icon="mdi-decimal-increase" hide-details variant="text" density="comfortable" />
                        <v-text-field v-if="item.dataType !== 'numeric'" placeholder="N/A" disabled hide-details variant="text" prepend-inner-icon="mdi-decimal-increase" density="comfortable" />
                    </template>
                    <template v-slot:item.actions="{ item }">
                        <v-icon @click="deleteAttribute(item)">mdi-delete</v-icon>
                    </template>
                </v-data-table>
            </v-card>
            <v-alert class="mb-2" v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDialog">
                Cancel
            </v-btn>
            <v-btn variant="text" @click="saveDialog">
                Submit
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>
    
<script>
import klcService from '@/klcService';
import dataModelHeaders from '@/data/dataModelHeaders.json';
import allowableDataTypes from '@/data/allowableDataTypes.json';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { validateInputField } from '@/js/dataValidationFunctions';
import { getDataModelAttributes } from '@/js/dataFlowFunctions.js';

export default {
    name: 'DialogManageDataModel',
    data() {
        return {
            dataModelHeaders,
            allowableDataTypes,
            isDialogOpen: false,
            addMode: false,
            editMode: false,
            currentAttribute: {},
            search: '',
            dataModel: [],
            dataTypeIcons: {
                'string': 'mdi-format-text',
                'numeric': 'mdi-pound-box-outline',
                'date': 'mdi-calendar-range',
                'boolean': 'mdi-toggle-switch-outline'
            },
            showValidationAlert: false,
            validationAlertText: ''
        }
    },
    methods: {
        openDialog() {
            this.dataModel = getDataModelAttributes();

            // Clear alerts and open dialog
            this.showValidationAlert = false;
            this.isDialogOpen = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        async saveDialog() {
            const issueAttributes = this.dataModel.filter((x) => !x.entity || !x.attribute || !x.dataType);
            if (issueAttributes.length === 0) {
                this.showValidationAlert = false;
                this.isDialogOpen = false;
            } else {
                this.validationAlertText = 'All rows must have an entity name, attribute name, and data type.';
                this.showValidationAlert = true;
            }
        },
        filterInputField(event, item, fieldName) {
            const fieldValue = event.target.value;
            item[fieldName] = validateInputField(fieldName, fieldValue);
        },
        addNewAttribute() {
            this.dataModel.unshift({
                entity: '',
                attribute: '',
                dataType: 'string',
                dataLength: null,
                dataPrecision: null
            });
        },
        deleteAttribute(item) {
            this.dataModel = this.dataModel.filter((x) => x.entity !== item.entity || x.attribute !== item.attribute);
        }
    },
    computed: {
        fieldTooltips() {
            const tooltips = {};
            const fieldList = Object.keys(inputFieldValidation);
            for (const field of fieldList) {
                tooltips[field] = inputFieldValidation[field].tooltip;
            }
            return tooltips;
        }
    }
}
</script>

<style lang="scss">
.dt-data-model {
    .v-field__input {
        font-size: 10.5pt !important;
    }

    .v-select__selection-text {
        font-size: 10.5pt !important;
    }

    .v-field__prepend-inner > i {
        margin-right: 8px;
        padding: 16px;
        border: 1px solid #444;
        background-color: #333;
    }

    .form-edit-attribute {
        width: 500px;
    }

    .add-btn {
        height: 45px;
        border: 1px solid;
        border-color: gray;
        font-size: 20px;
    }
}
.v-theme--light .dt-data-model {
    .v-field__prepend-inner > i {
        border: 1px solid #003087;
        background-color: transparent !important;
    }
}
</style>