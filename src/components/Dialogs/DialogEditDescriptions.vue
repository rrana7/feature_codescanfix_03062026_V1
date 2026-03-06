<template>
    <v-dialog v-model="isDialogOpen" max-width="500px">
        <v-container>
            <v-card class="pa-0 mb-4 border-sm">
                <v-card-title>
                    <span class="text-h5">Edit Project Description</span>
                </v-card-title>
                <v-card-text>
                    <v-form class="py-2">

                        <v-label class="mb-2">
                            Project Name <span class="mx-1 text-red">*</span>
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-label>
                        <v-text-field name="projectName" label="" v-model="projectName" variant="outlined" disabled
                            clearable></v-text-field>

                        <v-label class="mb-2">
                            Description <span class="mx-1 text-red">*</span>
                            <v-tooltip :text="fieldTooltips.projectDescription">
                                <template v-slot:activator="{ props }">
                                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                </template>
                            </v-tooltip>
                        </v-label>
                        <v-textarea name="projectDescription" label="" rows="2" v-model="projectDescription"
                            @input="filterInputField($event, 'projectDescription')" variant="outlined" no-resize
                            clearable></v-textarea>

                    </v-form>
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
        </v-container>
    </v-dialog>
</template>
<script>
    import klcService from '@/klcService';
    import { validateInputField } from '@/js/dataValidationFunctions.js';
    import inputFieldValidation from '@/data/inputFieldValidation.json';

    export default {
        name: "DialogEditDescriptions",
        data() {
           return {
                isDialogOpen: false,
                description: '',
                filteredItems: [],
                projectName: '',
                projectDescription: '',
                originalDataflows: []
            };
        },
        methods: {
            openDialog() {
                let { projectName, projectDescription } = this.$store.state;
                this.isDialogOpen = true;
                this.projectName = projectName;
                this.projectDescription = projectDescription;
            },
            closeDialog() {
                this.isDialogOpen = false;
            },
            async saveDialog() {
                const { projectName, projectId } = this.$store.state;
                const res = await klcService.updateProject(projectName, projectId, { description: this.projectDescription });
                if (res.success) {
                    this.$store.commit('setProjectDescription', res.data.description);
                    const response = await klcService.getProjectList();
                    if (response.success) {
                        this.$store.commit('setProjectList', response.data);

                    }
                    this.closeDialog();
                } else {
                    alert('Backend error getting data flow');
                }
            },
            filterInputField(event, fieldName) {
                const fieldValue = event.target.value;
                this[fieldName] = validateInputField(fieldName, fieldValue);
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