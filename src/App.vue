<template>
<div :class="{ loading: isLoading, executing: isExecuting }">
    <v-app v-if="this.csrfToken">
        <div id="klc-page" :class="{ 'scrollable': isDesignerRoute || isHelpRoute || isDashboardsRoute || isDataStoreRoute }">
            <v-main>
                <router-view />
            </v-main>
        </div>
        <Footer />
    </v-app>
</div>
</template>

<script>
import axios from 'axios';
import Footer from "@/components/Navigation/Footer";
import klcService from '@/klcService';

export default {
    name: "App",
    async created() {
        await this.fetchCsrfToken();
        await klcService.fetchEnvParameters();
    },
    components: {
        Footer,
    },
    data() {
        return {
            csrfToken: ''
        };
    },
    methods: {
        async fetchCsrfToken() {
            try {
                const response = await axios.get('/api/csrf-token');
                this.$store.commit('setCsrfToken', response.data.csrfToken);
                this.csrfToken = response.data.csrfToken;
            } catch (error) {
                console.error('Failed to fetch CSRF token', error);
            }
        }
    },
    computed: {
        isLoading() {
            return this.$store.getters.getLoading;
        },
        isExecuting() {
            return this.$store.getters.getExecuting;
        },
        isDesignerRoute() {
            return this.$route.name === 'designer';
        },
        isHelpRoute() {
            return this.$route.name === 'Help';
        },
        isDashboardsRoute() {
            return this.$route.name === 'dashboards';
        },
        isDataStoreRoute() {
            return this.$route.name === 'datastores';
        }
    },
    async mounted() {
        this.$vuetify.theme.global.name = this.$store.state.theme;
    }
};
</script>

<style lang="scss" scoped>
#klc-page {
    padding: 24px;
    overflow: hidden;
    height: 100vh;
}

#klc-page.scrollable {
    overflow: auto;
}
</style>

<style>
/* Global scrollbar styling */
html {
    overflow: hidden !important;
}

/* Width */
::-webkit-scrollbar {
    width: 8px !important;
    height: 8px !important;
}

/* Track */
::-webkit-scrollbar-track {
    background: #bbb;
}

/* Handle */
::-webkit-scrollbar-thumb {
    background: #444;
}

/* Handle on hover */
::-webkit-scrollbar-thumb:hover {
    background: #666 !important;
}

/* Base loading state */
.loading {
    cursor: wait;
    pointer-events: auto;
}

/* Disable everything by default during loading */
.loading *:not(.clickable-during-loading) {
    cursor: wait !important;
    pointer-events: none !important;
    user-select: none !important;
}

/* Re-enable specific elements during loading */
.loading .clickable-during-loading {
    pointer-events: auto !important;
    cursor: default !important;
    user-select: auto !important;
}

/* Base execution state */
.executing {
    cursor: wait;
    pointer-events: auto;
}

/* Disable everything by default during execution */
.executing *:not(.clickable-during-executing) {
    cursor: wait !important;
    pointer-events: none !important;
    user-select: none !important;
}

/* Re-enable specific elements during execution */
.executing .clickable-during-executing {
    pointer-events: auto !important;
    cursor: default !important;
    user-select: auto !important;
}

.v-tooltip.v-overlay > .v-overlay__content {
     background: rgba(var(--v-theme-accent2), 1); /* Full opacity */
     color: rgb(var(--v-theme-accent4)); /* Use secondary color for text */
}
</style>