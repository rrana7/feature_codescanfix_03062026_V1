import { useVueFlow, Position } from '@vue-flow/core';
import { ref, watch } from 'vue';


/**
 * In a real world scenario you'd want to avoid creating refs in a global scope like this as they might not be cleaned up properly.
 * @type {{draggedType: Ref<string|null>, isDragOver: Ref<boolean>, isDragging: Ref<boolean>}}
 */
const state = {
    /**
     * The type of the node being dragged.
     */
    draggedType: ref(null),
    isDragOver: ref(false),
    isDragging: ref(false),
}

export default function useDragAndDrop() {
    const { draggedType, isDragOver, isDragging } = state;

    const { addNodes, screenToFlowCoordinate, onNodesInitialized, updateNode, findNode } = useVueFlow();

    watch(isDragging, (dragging) => {
        document.body.style.userSelect = dragging ? 'none' : ''
    });

    function onDragStart(event, type, id) {
        if (event.dataTransfer) {
            event.dataTransfer.setData('application/vueflow', type);
            event.dataTransfer.effectAllowed = 'move';
        }

        draggedType.id = id;
        draggedType.value = type;
        isDragging.value = true;

        document.addEventListener('drop', onDragEnd);
    }

    /**
     * Handles the drag over event.
     *
     * @param {DragEvent} event
     */
    function onDragOver(event) {
        event.preventDefault();

        if (draggedType.value) {
            isDragOver.value = true;

            if (event.dataTransfer) {
                event.dataTransfer.dropEffect = 'move';
            }
        }
    }

    function onDragLeave() {
        isDragOver.value = false;
    }

    function onDragEnd(event) {
        isDragging.value = false;
        isDragOver.value = false;
        draggedType.value = null;
        document.removeEventListener('drop', onDragEnd);
    }

    /**
     * Handles the drop event.
     *
     * @param {DragEvent} event
     */
    function onDrop(event) {
        const nodeId = draggedType.id;

        const nodeType = draggedType.value;

        const position = screenToFlowCoordinate({
            x: event.clientX,
            y: event.clientY,
        });
        
        const newNode = {
            id: nodeId,
            type: draggedType.value,
            position,
            data: {
                label: nodeId,
                toolbarPosition: Position.Top,
                height: nodeType === 'process' ? 300 : 125,
                width: nodeType === 'process' ? 200 : 125,
                props: {} // Initialize props object for node properties
            }
        };

        // attachNodeToParent(newNode, event.target);

        /**
         * Align node position after drop, so it's centered to the mouse
         *
         * We can hook into events even in a callback, and we can remove the event listener after it's been called.
         */
        const { off } = onNodesInitialized(() => {
            updateNode(nodeId, (node) => ({
                position: {
                    x: node.position.x - node.dimensions.width / 2,
                    y: node.position.y - node.dimensions.height / 2
                },
            }));

            off();
        });

        addNodes(newNode);
    }

    /**
     * Attached a node to parent it was dragged onto
     */
    function attachNodeToParent(node, parent) {
        const parentId = parent.getAttribute('processid') || '';

        if (node.type === 'decision-table' && parentId) {
            const parentName = findNode(parentId).data.processName;

            if (parentName) {
                node.parentNode = parentId;
                node.extent = 'parent';
                node.data.processId = parentId;
            }
        }
    }

    /** 
     * Clones a Node given a Node id
     */
    /*
    function cloneNode(id) {
        const currNode = JSON.parse(JSON.stringify(findNode(id)));
        const nodeId = getId();
        
        const newNode = {
            id: nodeId,
            type: currNode.type,
            position: {
                x: currNode.position.x + currNode.dimensions.width + 20,
                y: currNode.position.y
            },
            data: currNode.data,
            parentNode: currNode.parentNode
        };

        if (newNode.type == 'decision-table' && currNode.parentNode) {
            newNode.extent = 'parent';
        }

        addNodes(newNode);
    }
    */

    return {
        draggedType,
        isDragOver,
        isDragging,
        onDragStart,
        onDragLeave,
        onDragOver,
        onDrop,
        attachNodeToParent,
        // cloneNode
    };
}