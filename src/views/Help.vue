<template>
    <NavBar />
    <HelpComponent />
    <SessionTimeoutWarning />
</template>

<script>
import NavBar from "@/components/Navigation/NavBar";
import HelpComponent from "@/components/Users/HelpComponent.vue";
import SessionTimeoutWarning from "@/components/Users/SessionTimeoutWarning.vue";

export default {
    name: "Settings",
    components: {
        NavBar,
        HelpComponent,
        SessionTimeoutWarning
    },
};
</script>
