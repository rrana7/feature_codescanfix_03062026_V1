<template>
<v-textarea label="Rule Group Name" rows="6" v-model="ruleGroup.name" variant="solo" hide-details single-line no-resize flat clearable></v-textarea>
</template>

<script>
export default {
    name: 'RuleGroupName',
    props: {
        ruleGroup: Object
    }
}
</script>