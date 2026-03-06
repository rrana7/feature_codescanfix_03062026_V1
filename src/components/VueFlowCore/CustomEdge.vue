<script setup>
import { BaseEdge, EdgeLabelRenderer, getBezierPath, useVueFlow } from '@vue-flow/core'
import { computed } from 'vue'
import { useStore } from 'vuex'

const store = useStore()

const hideEdgeRemoval = computed(() => store.state.dataFlowSettings?.hideEdgeRemoval ?? true)

const props = defineProps({
  id: {
    type: String,
    required: true,
  },
  sourceX: {
    type: Number,
    required: true,
  },
  sourceY: {
    type: Number,
    required: true,
  },
  targetX: {
    type: Number,
    required: true,
  },
  targetY: {
    type: Number,
    required: true,
  },
  sourcePosition: {
    type: String,
    required: true,
  },
  targetPosition: {
    type: String,
    required: true,
  },
  markerEnd: {
    type: String,
    required: false,
  },
  style: {
    type: Object,
    required: false,
  },
  data: {
    type: Object,
    required: false,
    default: () => ({})
  },
})

const { removeEdges, findEdge } = useVueFlow()

const path = computed(() => getBezierPath(props))

function selectEdge() {
  const edge = findEdge(props.id)
  if (edge) edge.selected = true
}
</script>

<script>
export default {
name: 'CustomeEdgeWithButton',
  inheritAttrs: false,
}
</script>

<template>
  <!-- You can use the `BaseEdge` component to create your own custom edge more easily -->
  <BaseEdge :id="id" :style="style" :path="path[0]" :marker-end="markerEnd" />

  <!-- Branch label for decision-point edges -->
  <EdgeLabelRenderer v-if="data?.branchLabel">
    <div
      :style="{
        pointerEvents: 'all',
        position: 'absolute',
        transform: `translate(-50%, -120%) translate(${path[1]}px,${path[2]}px)`,
        fontSize: '11px',
        fontWeight: 'bold',
        background: 'rgba(100,100,100,0.8)',
        color: 'white',
        padding: '2px 8px',
        borderRadius: '4px',
        whiteSpace: 'nowrap',
        cursor: 'pointer'
      }"
      class="nodrag nopan"
      @click="selectEdge"
    >
      {{ data.branchLabel }}
    </div>
  </EdgeLabelRenderer>

  <!-- Use the `EdgeLabelRenderer` to escape the SVG world of edges and render your own custom label in a `<div>` ctx -->
  <EdgeLabelRenderer v-if="!hideEdgeRemoval">
    <div
      :style="{
        pointerEvents: 'all',
        position: 'absolute',
        transform: `translate(-50%, -50%) translate(${path[1]}px,${path[2]}px)`
      }"
      class="nodrag nopan"
    >
      <button class="edgebutton" @click="removeEdges(id)">×</button>
    </div>
  </EdgeLabelRenderer>
</template>
<style>
.edgebutton {
    padding: 5px 10px; 
    font-size: 30px;
    border-radius:999px;
    cursor:pointer
}

.edgebutton:hover {
    transform:scale(1.1);
    transition:all ease .5s;
    box-shadow:0 0 0 2px #10b98180,0 0 0 4px #10b981
}
</style>
