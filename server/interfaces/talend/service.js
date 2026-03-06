const fs = require('fs').promises;
const { parseStringPromise } = require('xml2js');
const componentConfig = require('./config');
const { mapComponent } = require('./components.js');
const componentMapping = {};

/**
 * Main function to orchestrate the Talend Job XML to KLC Data Flow JSON transformation.
 */
async function main(filePath) {
    try {
        console.info('Starting the transformation process.');

        const xmlContent = await fs.readFile(filePath, 'utf-8');
        const parsedXml = await parseStringPromise(xmlContent);

        // Transform parsed XML to intermediate JSON format
        const intermediateJson = transformXmlToIntermediateJson(parsedXml, componentConfig);

        // Transform intermediate JSON to desired JSON format
        const desiredJson = transformIntermediateJsonToDesiredJson([intermediateJson]);

        return desiredJson;
    } catch (error) {
        console.error('Error occurred during processing:', { message: error.message, stack: error.stack });
        throw error;
    }
}


/**
 * Transforms the parsed XML data to an intermediate JSON format.
 * @param {Object} parsedXml - The parsed XML data in JSON format.
 * @param {Object} componentConfig - The configuration for components.
 * @returns {Object} - The intermediate JSON format.
 */
function transformXmlToIntermediateJson(parsedXml, componentConfig) {
    try {
        const processType = parsedXml['talendfile:ProcessType'];
        const skippedNodes = new Set();
        const components = getComponents(processType, skippedNodes)
        const connections = getConnections(processType, skippedNodes);

        console.info('Transformed XML to intermediate JSON.');
        return { name: processType.name[0], version: processType.$.version, components, connections };
    } catch (error) {
        console.error('Error transforming XML to intermediate JSON:', { message: error.message, stack: error.stack });
        throw error;
    }
}


function getComponents(processType, skippedNodes) {

    processType.node.map((node, index) => {
        const componentConfigForNode = componentConfig[node.$.componentName];


        if (componentConfigForNode.skip) {
            skippedNodes.add(node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value);
            return null;
        }
        const nodeIndex = index + 1;
        const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
        const alias = (uniqueName.split("_").length == 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();
        const id = `dndnode_${nodeIndex}`;
        componentMapping[uniqueName] = { id, alias };
    }).filter(component => component !== null);


    return processType.node.map((node, index) => {
        // const componentConfigForNode = componentConfig[node.$.componentName];


        // if (componentConfigForNode.skip) {
        //   skippedNodes.add(node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value);
        //   return null;
        // }

        const nodeIndex = index + 1;
        // const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
        // const alias = (uniqueName.split("_").length == 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();
        // const id = `dndnode_${nodeIndex}`;
        // componentMapping[uniqueName] = { id, alias };
        // if (!componentConfigForNode) {
        //   throw new Error(`Component configuration not found for ${node.$.componentName}`);
        // }
        return mapComponent(node, nodeIndex, processType, skippedNodes, componentMapping);

    }).filter(component => component !== null);
}


function getConnections(processType, skippedNodes) {
    return processType.connection.map(conn => {
        const sourceId = componentMapping[conn.$.source]?.id || conn.$.source;
        const targetId = componentMapping[conn.$.target]?.id || conn.$.target;

        if (skippedNodes.has(sourceId)) {
            return null;
        }

        if (skippedNodes.has(targetId)) {
            const newTarget = findNextValidTarget(conn.$.target, processType, skippedNodes);
            const newTargetId = componentMapping[newTarget]?.id || conn.$.target;
            if (newTargetId) {
                return {
                    source: sourceId,
                    target: newTargetId,
                    type: conn.$.connectorName,
                    rowName: conn.$.label,
                };
            }
            return null;
        }

        return { source: sourceId, target: targetId, type: conn.$.connectorName, rowName: conn.$.label };
    }).filter(conn => conn !== null);
}

function findNextValidTarget(currentTarget, processType, skippedNodes) {
    let nextConnection = processType.connection.find(conn => conn.$.source === currentTarget);
    while (nextConnection && skippedNodes.has(nextConnection.$.target)) {
        nextConnection = processType.connection.find(conn => conn.$.source === nextConnection.$.target);
    }
    return nextConnection ? nextConnection.$.target : null;
}

/**
 * Combines the intermediate JSON and transforms it to the desired JSON format.
 * @param {Object[]} intermediateJsonList - The intermediate JSON format data.
 * @returns {Object} - The desired JSON format.
 */
function transformIntermediateJsonToDesiredJson(intermediateJsonList) {
    try {
        const input = intermediateJsonList[0];

        if (!input || !input.components || !input.connections) {
            throw new Error('Invalid intermediate JSON format');
        }

        const nodes = input.components.map(component => transformComponentToNode(component, input.connections));
        const edges = input.connections.map(transformConnectionToEdge);

        console.info('Transformed intermediate JSON to desired JSON.');
        return {
            id: 1,
            flow: { nodes, edges, position: [0, 0], zoom: 0, viewport: { x: 0, y: 0, zoom: 0 } },
            fileData: {}
        };
    } catch (error) {
        console.error('Error transforming intermediate JSON to desired JSON:', { message: error.message, stack: error.stack });
        throw error;
    }
}

/**
 * Transforms a component to a node in the desired JSON format based on the config.
 * @param {Object} component - The component to transform.
 * @param {Object[]} connections - The connections to use for determining input nodes.
 * @returns {Object} - The transformed node in the desired JSON format.
 */
function transformComponentToNode(component, connections) {
    const config = componentConfig[component.name];
    if (!config) {
        throw new Error(`Configuration for component ${component.name} not found`);
    }

    const inputNodes = getInputNodes(component, connections);
    return {
        id: component.id,
        initialized: false,
        position: { x: 0, y: 0 },
        type: component.type,
        data: {
            label: component.id,
            toolbarPosition: 'top',
            inputNodes,
            props: { ...component.properties, alias: component.alias }
        }
    };
}


/**
 * Retrieves input nodes based on the connections for a given component.
 * @param {Object} component - The component object.
 * @param {Object[]} connections - The connections to check for input nodes.
 * @returns {Object[]} - The input nodes for the component.
 */
function getInputNodes(component, connections) {
    return connections.reduce((inputNodes, connection) => {
        if (connection.target === component.id) {
            const sourceComponentEntry = Object.entries(componentMapping).find(([key, value]) => value.id === connection.source);
            const sourceAlias = sourceComponentEntry ? sourceComponentEntry[1].alias : connection.rowName;
            const sourceType = componentConfig[sourceComponentEntry ? sourceComponentEntry[0].split("_")[0] : 'unknown']?.type || 'unknown';

            inputNodes.push({
                title: connection.source,
                value: { id: connection.source, alias: sourceAlias, type: sourceType }
            });
        }
        return inputNodes;
    }, []);
}

/**
 * Transforms a connection to an edge in the desired JSON format.
 * @param {Object} connection - The connection object.
 * @returns {Object} - The transformed edge in the desired JSON format.
 */
function transformConnectionToEdge(connection) {
    return {
        id: `vueflow__edge-${connection.source}-${connection.target}`,
        type: 'default',
        source: connection.source,
        target: connection.target,
        sourceHandle: null,
        targetHandle: null,
        data: {},
        label: "",
        sourceX: 0,
        sourceY: 0,
        targetX: 0,
        targetY: 0
    };
}

module.exports = { main };