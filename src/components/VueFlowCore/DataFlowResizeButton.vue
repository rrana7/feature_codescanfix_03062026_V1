<template>
<div class="draggable-button clickable-during-loading" @mousedown="startDragging" @touchstart="startDragging">
    <v-icon>mdi-drag-horizontal</v-icon>
</div>
</template>

<script>
export default {
    methods: {
        startDragging(event) {
            event.preventDefault();
            window.addEventListener('mousemove', this.handleDragging);
            window.addEventListener('touchmove', this.handleDragging);
            window.addEventListener('mouseup', this.stopDragging);
            window.addEventListener('touchend', this.stopDragging);
        },
        handleDragging(event) {
            // Calculate the new canvas height
            const clientY = event.clientY || event.touches[0].clientY;
            const canvasElement = document.getElementById('data-flow-canvas');
            const canvasRect = canvasElement.getBoundingClientRect();
            const newHeight = clientY - canvasRect.top;

            // Restrict the new height to be at least 200px
            const minHeight = 200;
            const maxHeight = window.innerHeight - 300;
            const restrictedHeight = Math.min(Math.max(newHeight, minHeight), maxHeight);

            // Update the height of the vue flow canvas
            canvasElement.style.height = restrictedHeight + 'px';
        },
        stopDragging() {
            window.removeEventListener('mousemove', this.handleDragging);
            window.removeEventListener('touchmove', this.handleDragging);
            window.removeEventListener('mouseup', this.stopDragging);
            window.removeEventListener('touchend', this.stopDragging);
        }
    },
};
</script>

<style lang="scss" scoped>
.draggable-button {
    display: flex;
    justify-content: center;
    align-items: center;
    width: 100%;
    height: 24px;
    cursor: ns-resize;

    .v-icon {
        color: #888;
    }
}
</style>
