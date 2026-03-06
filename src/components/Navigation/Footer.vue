<template>
<v-footer app border>
    <span>&copy; 2025 KPMG LLP, a Delaware limited liability partnership and a member firm
        of the KPMG global organization of independent member firms affiliated with KPMG International Limited,
        a private English company limited by guarantee. All rights reserved.</span>
</v-footer>
</template>

<script>
export default {
    name: 'Footer',
};
</script>

<style lang="scss" scoped>
footer {
    position: fixed;
    text-align: center;
    width: 100% !important;
    left: 0 !important;
    bottom: 0 !important;
    z-index: 2300 !important;

    span {
        width: 100%;
        font-size: 8pt;
        line-height: 1.25;
        padding: 5px;
    }
}
</style>
