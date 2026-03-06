<template>
<v-dialog data-cy="project-dialog" v-model="isDialogOpen" max-width="500px">
    <v-card class="pa-2">
        <v-card-title>
            <span class="text-h5">Add New Project</span>
        </v-card-title>
        <v-card-subtitle>
            <span>Each field must contain at least one non-space character.</span>
        </v-card-subtitle>
        <v-card-text>
            <v-form class="py-2">
                <v-label class="mb-2">
                    Type <span class="mx-1 text-red">*</span>
                </v-label>
                <v-select data-cy="project-type" name="projectType" label="" v-model="projectType" :items="allowableProjectTypes" variant="outlined"></v-select>

                <v-label class="mb-2">
                    Name <span class="mx-1 text-red">*</span>
                    <v-tooltip :text="fieldTooltips.projectName">
                        <template v-slot:activator="{ props }">
                            <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                        </template>
                    </v-tooltip>
                </v-label>
                <v-text-field name="projectName" label="" v-model="projectName" @input="filterInputField($event, 'projectName')" variant="outlined" clearable></v-text-field>

                <v-label class="mb-2">
                    Description <span class="mx-1 text-red">*</span>
                    <v-tooltip :text="fieldTooltips.projectDescription">
                        <template v-slot:activator="{ props }">
                            <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                        </template>
                    </v-tooltip>
                </v-label>
                <v-textarea name="projectDescription" label="" rows="2" v-model="projectDescription" @input="filterInputField($event, 'projectDescription')" variant="outlined" no-resize clearable></v-textarea>

                <v-label class="mb-2">
                    Version <span class="mx-1 text-red">*</span>
                    <v-tooltip :text="fieldTooltips.projectVersion">
                        <template v-slot:activator="{ props }">
                            <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                        </template>
                    </v-tooltip>
                </v-label>
                <v-text-field name="projectVersion" label="" v-model="projectVersion" @input="filterInputField($event, 'projectVersion')" variant="outlined" clearable></v-text-field>
            </v-form>
            <v-alert class="error-alert" v-if="showProjectValidation" density="compact" :text="projectValidationText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeAddProjectDialog">
                Cancel
            </v-btn>
            <v-btn class="project-submit" variant="text" @click="saveAddProjectDialog">
                Submit
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

<script>
import allowableProjectTypes from '@/data/allowableProjectTypes.json';
import klcService from '@/klcService';
import { validateInputField } from '@/js/dataValidationFunctions.js';
import inputFieldValidation from '@/data/inputFieldValidation.json';

export default {
    name: 'DialogAddProject',
    data() {
        return {
            allowableProjectTypes,
            isDialogOpen: false,
            projectType: '',
            projectName: '',
            projectDescription: '',
            projectVersion: '',
            showProjectValidation: false,
            projectValidationText: ''
        };
    },
    methods: {
        openAddProjectDialog() {
            this.projectName = '';
            this.projectDescription = '';
            this.projectVersion = '';
            this.showProjectValidation = false;
            this.projectValidationText = '';
            this.isDialogOpen = true;
        },
        closeAddProjectDialog() {
            this.isDialogOpen = false;
        },
        async saveAddProjectDialog() {
            const projectType = (this.projectType || '').trim();
            const projectName = (this.projectName || '').trim();
            const projectDescription = (this.projectDescription || '').trim();
            const projectVersion = (this.projectVersion || '').trim();

            if (projectType && projectName && projectDescription && projectVersion) {
                const res = await klcService.createProject(projectType, projectName, projectDescription, projectVersion);
                if (res.success) {
                    await this.getProjectList();
                    const projectList = this.$store.state.projects;
                    let newProject = projectList.find((project) => { return project.name === projectName } );
                    // Load new project
                    const project = {
                        type: projectType,
                        name: projectName,
                        version: projectVersion,
                        description: projectDescription,
                        _id: newProject._id
                    };
                    this.$store.commit('setProject', project);
                    this.isDialogOpen = false;

                    // Navigate to the Designer tab
                    this.$router.push({ name: 'designer' });

                } else {
                    this.projectValidationText = 'Backend error creating project.';
                    this.showProjectValidation = true;
                }
            } else {
                this.projectValidationText = 'Please fill in all required fields.';
                this.showProjectValidation = true;
            }
        },
        filterInputField(event, fieldName) {
            const fieldValue = event.target.value;
            this[fieldName] = validateInputField(fieldName, fieldValue);
        },
        async getProjectList() {
            const res = await klcService.getProjectList();
            if (res.success) {
                this.$store.commit('setProjectList', res.data);
            } else {
                this.projectValidationText = 'Backend error getting project data.';
                this.showProjectValidation = true;
            }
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
