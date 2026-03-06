<template>
    <NavBar />
    <DialogSettings />
    <SessionTimeoutWarning />
</template>

<script>
import NavBar from "@/components/Navigation/NavBar";
import DialogSettings from "@/components/Dialogs/DialogSettings.vue";
import SessionTimeoutWarning from "@/components/Users/SessionTimeoutWarning.vue";

export default {
    name: "Settings",
    components: {
        NavBar,
        DialogSettings,
        SessionTimeoutWarning
    },
};
</script>
