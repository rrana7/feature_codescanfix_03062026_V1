<template>
    <v-container>
        <pre class="pa-2 text-red">{{ error }}</pre>
    </v-container>
</template>

<script>
export default {
    name: "DataFlowExecutionFailure",
    props: {
        error: String
    }
};
</script>

<style lang="scss" scoped>
pre {
  white-space: pre-wrap;      /* Preserve line breaks and allow wrapping */
  word-wrap: break-word;      /* Break words that are too long to fit */
  overflow-x: auto;           /* Add horizontal scrolling if content overflows */
}
</style>