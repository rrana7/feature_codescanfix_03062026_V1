<template>
    <NavBar />
    <router-view />
    <DocumentationStatusIndicator />
    <SessionTimeoutWarning />
    <ChatBot v-if="envParameters?.enableGenAI === 'yes'" />
</template>

<script>
import NavBar from '@/components/Navigation/NavBar';
import DocumentationStatusIndicator from '@/components/Documentation/DocumentationStatusIndicator';
import SessionTimeoutWarning from '@/components/Users/SessionTimeoutWarning';
import ChatBot from '@/components/ChatBot/ChatBot.vue';

export default {
    name: 'Main',
    components: {
        NavBar,
        DocumentationStatusIndicator,
        SessionTimeoutWarning,
        ChatBot
    },
    computed: {
        envParameters() {
            return this.$store.state.envParameters;
        }
    }
};
</script>
