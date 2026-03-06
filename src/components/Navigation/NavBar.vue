<template>
    <v-app-bar app clipped-left clipped-right>
        <v-app-bar-nav-icon v-if="showProjectFeatures" :disabled="!projectName || !isDesignerRoute" @click="toggleLeftBar" class="clickable-during-loading"></v-app-bar-nav-icon>
        
        <div class="klc-logo font-weight-medium font-italic" style="cursor: pointer;" @click="resetAndGoHome">
            <img src="/kpmg_blue.png" v-show="isLightTheme" />
            <img src="/kpmg_white.png" v-show="isDarkTheme" />
            <!-- <span class="text-lowcodetext">Modeling Platform</span> -->
        </div>

        <v-menu v-if="showProjectFeatures" width="500" :close-on-content-click="false" v-model="projectsMenuOpen">
            <template v-slot:activator="{ props }">
                <v-btn v-bind="props" variant="text" class="projects-dropdown" height="100%">
                    <v-icon class="mr-2">mdi-folder-outline</v-icon>
                    PROJECTS
                    <v-icon class="ml-1">mdi-chevron-down</v-icon>
                </v-btn>
            </template>
        
            <v-list class="pa-0">
                <v-list-item class="px-4 pb-2">
                    <v-row no-gutters align="center">
                        <v-col>
                            <v-text-field
                                v-model="projectFilter"
                                placeholder="Filter projects..."
                                prepend-inner-icon="mdi-magnify"
                                density="compact"
                                variant="outlined"
                                hide-details
                                clearable
                                @click.stop
                                @keydown.stop
                            ></v-text-field>
                        </v-col>
                        <v-col cols="auto" class="ml-2">
                            <v-tooltip text="Create New Project" location="bottom">
                                <template v-slot:activator="{ props }">
                                    <v-btn
                                        v-if="canCreate"
                                        v-bind="props"
                                        icon="mdi-plus-circle-outline"
                                        variant="text"
                                        @click.stop="openAddProjectDialog"
                                        data-cy="create-project-btn"
                                    ></v-btn>
                                </template>
                            </v-tooltip>
                        </v-col>
                    </v-row>
                </v-list-item>

                <v-divider></v-divider>
                
                <div class="projects-scroll-container">
                    <v-list-item class="py-4 project-item" v-for="(project, i) in filteredProjects" :key="i" @click="loadProject(project)">
                        <template v-slot:append>
                            <v-btn v-if="canDelete" class="ml-4 delete-project-btn" icon="mdi-trash-can" variant="text"
                                @click.stop="openDeleteProjectDialog(project)"></v-btn>
                        </template>
                        <v-list-item-title class="cy-test">{{ project.name }}</v-list-item-title>
                        <v-list-item-subtitle>Type: {{ project.type }}</v-list-item-subtitle>
                        <v-list-item-subtitle>Version: {{ project.version }}</v-list-item-subtitle>
                        <v-list-item-subtitle>Description: {{ project.description }}</v-list-item-subtitle>
                    </v-list-item>
                    <v-list-item v-if="filteredProjects.length == 0">
                        <v-sheet>
                            <v-list-item-title>{{ projectFilter ? 'No matching projects' : 'No Projects Found' }}</v-list-item-title>
                        </v-sheet>
                    </v-list-item>
                </div>
            </v-list>
        </v-menu>

        <v-tabs v-if="projectName && showProjectFeatures && !isHomeRoute" v-model="currentTab" show-arrows>
            <v-tab :to="{ name: 'datastores' }" value="datastores">
                <v-icon class="mr-2">mdi-database</v-icon>
                Data Stores
            </v-tab>
            <v-tab :to="{ name: 'designer' }" value="designer">
                <v-icon class="mr-2">mdi-draw</v-icon>
                Designer
            </v-tab>
            <v-tab v-if="envParameters?.enableGenAI === 'yes'" :to="{ name: 'documentation' }" value="documentation">
                <v-icon class="mr-2">mdi-lightbulb-outline</v-icon>
                Knowledge Base
            </v-tab>
            <!-- <v-tab v-if="envParameters?.enableGenAI === 'yes'" :to="{ name: 'reports' }" value="reports">
                <v-icon class="mr-2">mdi-file-document-outline</v-icon>
                Reports
            </v-tab> -->
            <v-tab v-if="envParameters?.enableGenAI === 'yes'" :to="{ name: 'personas' }" value="personas">
                <v-icon class="mr-2">mdi-robot-outline</v-icon>
                Personas
            </v-tab>
            <v-tab :to="{ name: 'dashboards' }" value="dashboards">
                <v-icon class="mr-2">mdi-view-dashboard</v-icon>
                Dashboards
            </v-tab>
        </v-tabs>

        <v-spacer></v-spacer>
        
        <v-tooltip :text="isDarkTheme ? 'Switch to Light Mode' : 'Switch to Dark Mode'" location="bottom">
            <template v-slot:activator="{ props }">
                <v-btn class="theme-toggle" v-bind="props" @click="toggleTheme" height="100%" size="large">
                    <v-icon>{{ isDarkTheme ? 'mdi-white-balance-sunny' : 'mdi-weather-night' }}</v-icon>
                </v-btn>
            </template>
        </v-tooltip>
        
        <v-menu v-if="isAuthenticated" open-on-hover width="150" :z-index="2500">
            <template v-slot:activator="{ props }">
                <v-btn class="settings-menu" v-bind="props" height="100%">
                    <v-icon>mdi-cog</v-icon>
                </v-btn>
            </template>
            <v-list class="border-sm">
                <v-list-item v-if="shouldShowHomeOption" @click="goToHome">
                        <v-list-item-title>Home</v-list-item-title>
                </v-list-item>
                <v-list-item @click="openDialogSettings">
                        <v-list-item-title>Settings</v-list-item-title>
                </v-list-item>
                <v-list-item v-if="currentRoute !== '/help'" class="help-label" @click="openHelpDialog">
                        <v-list-item-title>Help</v-list-item-title>
                </v-list-item>
                <v-list-item @click="logout">
                        <v-list-item-title>Log Out</v-list-item-title>
                </v-list-item>
            </v-list>
        </v-menu>

        <v-app-bar-nav-icon v-if="showProjectFeatures" :disabled="!projectName || !dataFlowName || !isDesignerRoute" @click="toggleRightBar" class="clickable-during-loading"></v-app-bar-nav-icon>
    </v-app-bar>
    
    <v-navigation-drawer v-if="isDesignerRoute" app clipped v-model="leftBarOpen" width="350">
        <NavBarSelectDataFlow />
    </v-navigation-drawer>

    <v-navigation-drawer v-if="isDesignerRoute" app clipped v-model="rightBarOpen" location="end" width="350">
        <NavBarNodeProperties />
    </v-navigation-drawer>
    
    <DialogAddProject ref="addProjectDialog" />
    <DialogDeleteProject ref="deleteProjectDialog" />
</template>

<script>
import klcService from '@/klcService';
import NavBarSelectDataFlow from '@/components/Navigation/NavBarSelectDataFlow';
import NavBarNodeProperties from '@/components/Navigation/NavBarNodeProperties';
import DialogAddProject from '@/components/Dialogs/DialogAddProject';
import DialogDeleteProject from '@/components/Dialogs/DialogDeleteProject';
import { sessionService } from '@/sessionService';

export default {
    name: 'NavBar',
    components: {
        NavBarSelectDataFlow,
        NavBarNodeProperties,
        DialogAddProject,
        DialogDeleteProject
    },
    data() {
        return {
            filter: '',
            theme: '',
            projectFilter: '',
            projectsMenuOpen: false
        };
    },
    methods: {
        resetAndGoHome() {
            // Logo click always goes to home page and resets state
            this.$store.commit('resetStoreData');
            this.$router.push('/');
            this.getProjectList();
        },
        goToHome() {
            // Menu Home click: go to designer if project loaded, else home
            if (this.projectName) {
                this.$router.push({ name: 'designer' });
            } else {
                this.$store.commit('resetStoreData');
                this.$router.push('/');
                this.getProjectList();
            }
        },
        toggleLeftBar() {
            this.$store.commit('toggleLeftBar');
        },
        toggleRightBar() {
            this.$store.commit('toggleRightBar');
        },
        toggleTheme() {
            // Toggle between light and dark themes
            const newTheme = this.theme === 'light' ? 'dark' : 'light';
            this.theme = newTheme;
            this.$store.commit('setTheme', newTheme);
            this.$vuetify.theme.global.name = newTheme;
        },

        logout() {
            sessionService.resetSessionTimer();
            this.$router.push('/login');
            this.$store.commit('resetStoreData');
            this.$store.commit('resetAuthData');
        },
        async getProjectList() {
            const res = await klcService.getProjectList();
            if (res.success) {
                this.$store.commit('setProjectList', res.data);
                // const currentProject = this.$store.state.projectName;
                // if(currentProject !== "") {
                //     const project = res.data.find(project => { return project.name === currentProject });
                //     if(project) this.loadProject(project);
                // }
            } else {
                alert('Backend error getting project data');
            }
        },
        async loadProject(project) {
            this.$store.commit('setProject', project);
            
            // If the project doesn't have optionalFieldsConfig loaded, fetch it from backend
            if (project.optionalFieldsConfig === undefined) {
                // Refresh project data from backend to get optionalFieldsConfig
                const projectsResponse = await klcService.getProjectList();
                if (projectsResponse.success) {
                    const updatedProject = projectsResponse.data.find(p => 
                        p.name === project.name && 
                        p.version === project.version
                    );
                    if (updatedProject) {
                        // Update the store with the complete project data including optionalFieldsConfig
                        this.$store.commit('setProject', updatedProject);
                    }
                }
            }
            
            await this.getDataFlowList(project.name, project.version);
            // Always navigate to designer when a project is selected
            this.$router.push({ name: 'designer' });
            // Close the projects menu and clear filter
            this.projectsMenuOpen = false;
            this.projectFilter = '';
        },        
        async getDataFlowList(projectName, projectVersion) {
            const res = await klcService.getDataFlowList(projectName, projectVersion);
            if (res.success) {
                this.$store.commit('setDataFlowsList', res.data);
            } else {
                alert('Backend error getting data flows');
            }
        },
        openAddProjectDialog() {
            const childComponent = this.$refs.addProjectDialog;
            if (childComponent && childComponent.openAddProjectDialog) {
                childComponent.openAddProjectDialog();
            }
            // Close the projects menu and clear filter
            this.projectsMenuOpen = false;
            this.projectFilter = '';
        },
        openDeleteProjectDialog(project) {
            const childComponent = this.$refs.deleteProjectDialog;
            if (childComponent && childComponent.openDeleteProjectDialog) {
                childComponent.openDeleteProjectDialog(project);
            }
        },
        openDialogSettings() {
            this.$router.push('/settings');
        },
        openHelpDialog() {
            this.$router.push('/help');
        },
        async getEntitlements() {
            const userId = this.$store.state.auth._id;
            if(userId) {
                const res = await klcService.getUserEntitlements(userId);
                if(res.success) {
                    this.$store.commit('setAuthentication', res.data);
                }
            }
        }
    },
    computed: {
        envParameters() {
            return this.$store.state.envParameters;
        },
        selectedNode() {
            return this.$store.state.selectedNode;
        },
        currentTab() {
            return this.$route.name;
        },
        isDesignerRoute() {
            return this.$route.name === 'designer';
        },
        isHomeRoute() {
            return this.$route.name === 'home';
        },
        isDataStoresRoute() {
            return this.$route.name === 'datastores';
        },
        isDocumentationRoute() {
            return this.$route.name === 'documentation';
        },
        isReportsRoute() {
            return this.$route.name === 'reports';
        },
        isPersonasRoute() {
            return this.$route.name === 'personas';
        },
        isDashboardsRoute() {
            return this.$route.name === 'dashboards';
        },
        isLightTheme() {
            return this.$vuetify.theme.name === 'light';
        },
        isDarkTheme() {
            return this.$vuetify.theme.name === 'dark';
        },
        projects() {
            return this.$store.state.projects || [];
        },
        filteredProjects() {
            if (!this.projectFilter) {
                return this.projects.slice().sort((a, b) => {
                    const dateA = new Date(a.updatedAt);
                    const dateB = new Date(b.updatedAt);
                    return dateB - dateA; // Most recent first
                });
            }
            const filter = this.projectFilter.toLowerCase();
            return this.projects.filter(project => 
                project.name.toLowerCase().includes(filter) ||
                project.type.toLowerCase().includes(filter) ||
                project.version.toLowerCase().includes(filter) ||
                (project.description && project.description.toLowerCase().includes(filter))
            ).sort((a, b) => {
                const dateA = new Date(a.updatedAt);
                const dateB = new Date(b.updatedAt);
                return dateB - dateA; // Most recent first
            });
        },
        projectName() {
            return this.$store.state.projectName;
        },
        dataFlowName() {
            return this.$store.state.dataFlowName;
        },
        leftBarOpen() {
            return this.$store.state.leftBarOpen && this.projectName && this.isDesignerRoute ? true : false;
        },
        rightBarOpen() {
            return this.$store.state.rightBarOpen && this.projectName && this.dataFlowName && this.isDesignerRoute ? true : false;
        },
        canCreate() {
            return this.$store.getters.getUserData.entitlements ? this.$store.getters.getUserData.entitlements.createProject : true;
        },
        canDelete() {
            return this.$store.getters.getUserData.entitlements ? this.$store.getters.getUserData.entitlements.deleteProject : true;
        },
        currentRoute() {
            return this.$route.path;
        },
        isAuthenticated() {
            // User is authenticated if not on login page
            return this.$route.path !== '/login';
        },
        showProjectFeatures() {
            // Show project-related features on home, datastores, designer, documentation, reports, and dashboards routes
            const routeName = this.$route.name;
            return routeName === 'home' || this.isDataStoresRoute || this.isDesignerRoute || this.isDocumentationRoute || this.isReportsRoute || this.isPersonasRoute || this.isDashboardsRoute;
        },
        shouldShowHomeOption() {
            const currentPath = this.$route.path;
            
            // Show Home if we're not already on home (/) or designer (/designer)
            if (this.projectName) {
                return currentPath !== '/designer';
            } else {
                return currentPath !== '/';
            }
        }
    },
    async mounted() {
        sessionService.startSessionTimer();
        await this.getProjectList();
        await this.getEntitlements();
        this.theme = this.$store.state.theme;
        this.$vuetify.theme.global.name = this.theme;
        
        // Restore optional fields config if we have an active project but missing config
        await this.$store.dispatch('restoreOptionalFieldsConfig');
    }
}
</script>

<style lang="scss" scoped>
.klc-logo {
    font-size: 1.5rem;
    min-width: 240px;
    margin-left: 20px;
    margin-right: 90px;

    img {
        height: 32px;
        margin-left: 8px;
        margin-right: 8px;
    }
}

.projects-dropdown {
    border-radius: 0;
    text-transform: none;
    letter-spacing: normal;
    font-size: 0.875rem;
    font-weight: 500;
}

.projects-scroll-container {
    max-height: calc(100vh - 300px);
    overflow-y: auto;
}

.project-item {
    cursor: pointer;
    transition: background-color 0.2s ease;
    
    &:hover {
        background-color: rgba(var(--v-theme-primary), 0.12);
    }
}
</style>
