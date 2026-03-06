<template>
    <DataFlowModeler />
</template>

<script>
import DataFlowModeler from '@/components/VueFlowCore/DataFlowModeler';
import klcService from '@/klcService';

export default {
    name: 'Designer',
    components: {
        DataFlowModeler
    },
    mounted() {
        // Ensure left bar is open when navigating to designer
        if (!this.$store.state.leftBarOpen && this.$store.state.projectName) {
            this.$store.commit('toggleLeftBar');
        }
        // Reload last opened dataflow when navigating back to designer
        // Add small delay to ensure Vue Flow canvas is mounted and ready
        this.$nextTick(() => {
            setTimeout(() => {
                this.reloadLastDataFlow();
            }, 100);
        });
    },
    methods: {
        async reloadLastDataFlow() {
            const projectDetails = this.$store.getters.getProjectDetails;
            const dataFlowDetails = this.$store.getters.getDataFlowDetails;
            
            // Only reload if we have a project and dataflow name persisted
            if (projectDetails.name && projectDetails.version && dataFlowDetails.name) {
                // Always fetch from backend and let setDataFlow handle draft loading
                // loadDataFlow will trigger canvas reset internally
                try {
                    const res = await klcService.getDataFlow(projectDetails.name, projectDetails.version, dataFlowDetails.name);
                    if (res.success) {
                        this.$store.commit('setDataFlow', res.data);
                    }
                } catch (error) {
                    console.error('Error reloading dataflow:', error);
                    // Silently fail - user can manually select a dataflow
                }
            }
        }
    }
};
</script>
