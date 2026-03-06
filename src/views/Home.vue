<template>
    <v-container fluid class="fill-height">
        <v-col cols="12" md="8" lg="6" class="text-center mx-auto">
            <v-icon size="80" color="grey-darken-2" class="mb-4">mdi-folder-open-outline</v-icon>
            <h2 class="text-h5 text-grey-darken-1 mb-2">No Project Selected</h2>
            <p class="text-body-1 text-grey-darken-1">Select a project from the Projects dropdown to get started.</p>
        </v-col>
    </v-container>
</template>

<script>
export default {
    name: 'Home'
};
</script>

<style scoped>
.fill-height {
    height: calc(100vh - 300px) !important;
    display: flex;
    align-items: center;
    opacity: 0.75;
}
</style>
