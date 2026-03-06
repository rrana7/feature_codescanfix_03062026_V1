<template>
    <v-container fluid class="pa-0">
        <v-row v-if="!isPdfReport && !isXmlContent && !isDocxContent" class="ma-0 px-4 py-2" align="center">
            <v-col>
                <v-text-field v-model="search" label="Search" prepend-inner-icon="mdi-magnify" variant="outlined"
                    hide-details single-line></v-text-field>
            </v-col>
            <v-col cols="auto" class="d-flex align-center ga-2">
                <v-tooltip v-if="hasThinkingSteps" text="View Agent Thinking Process">
                    <template v-slot:activator="{ props: thinkingProps }">
                        <v-btn class="thinking-btn" v-bind="thinkingProps" @click="showThinkingDialog = true" variant="text">
                            <v-icon>mdi-brain</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
                <v-tooltip text="Download Execution Result">
                    <template v-slot:activator="{ props: saveResultsProps }">
                        <v-btn data-cy="download-execution-result" class="download-btn" v-bind="saveResultsProps" @click="downloadExecutionResult"
                            variant="text">
                            <v-icon>mdi-download-circle-outline</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </v-col>
        </v-row>
        <v-card v-if="!isPdfReport && !isXmlContent && !isDocxContent" class="mx-0 mt-2">
            <v-data-table class="px-4" :headers="formattedHeaders" :items="items" :search="search"></v-data-table>
        </v-card>
        <!-- Thinking Process button for PDF/Document views -->
        <v-row v-if="(isPdfReport || isDocxContent || isXmlContent) && hasThinkingSteps" class="ma-0 px-4 pt-2 pb-0" align="center">
            <v-spacer></v-spacer>
            <v-col cols="auto">
                <v-tooltip text="View Agent Thinking Process">
                    <template v-slot:activator="{ props: thinkingProps }">
                        <v-btn class="thinking-btn" v-bind="thinkingProps" @click="showThinkingDialog = true" variant="text">
                            <v-icon>mdi-brain</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </v-col>
        </v-row>
        <v-card v-if="isPdfReport" class="mx-4 mt-2 pa-4" flat>
            <iframe :src="pdfDataUrl" style="width: 100%; height: 800px; border: none; margin: 1px !important;"></iframe>
        </v-card>
        <v-card v-if="isDocxContent" class="mx-4 mt-2 pa-4" flat>
            <v-row class="ma-0 py-2" align="center">
                <v-col>
                    <v-icon class="mr-2">mdi-file-word-outline</v-icon>
                    <span class="text-body-1 font-weight-medium">{{ fileName || 'agent_output.docx' }}</span>
                </v-col>
                <v-col cols="auto">
                    <v-tooltip text="Download DOCX">
                        <template v-slot:activator="{ props: downloadProps }">
                            <v-btn class="download-btn" v-bind="downloadProps" @click="downloadExecutionResult" variant="text">
                                <v-icon>mdi-download-circle-outline</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>
                </v-col>
            </v-row>
            <div class="text-body-2 text-grey pa-4 text-center">
                <v-icon size="48" color="grey-lighten-1" class="mb-2">mdi-file-word-outline</v-icon>
                <p>DOCX document generated. Click download to save.</p>
            </div>
        </v-card>
        <v-card v-if="isXmlContent" class="mx-4 mt-2" flat>
            <v-row class="ma-0 px-4 py-2" align="center">
                <v-col></v-col>
                <v-col cols="auto">
                    <v-tooltip text="Download XML">
                        <template v-slot:activator="{ props: downloadProps }">
                            <v-btn class="download-btn" v-bind="downloadProps" @click="downloadExecutionResult" variant="text">
                                <v-icon>mdi-download-circle-outline</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>
                </v-col>
            </v-row>
            <pre class="xml-code-viewer pa-4"><code>{{ xmlContent }}</code></pre>
        </v-card>

        <!-- Agent Thinking Dialog -->
        <AgentThinkingDialog
            v-model="showThinkingDialog"
            :steps="thinkingSteps || []"
            :personaName="personaName || ''"
        />
    </v-container>
</template>

<script>
import klcService from '@/klcService';
import AgentThinkingDialog from '@/components/VueFlowCore/AgentThinkingDialog';

export default {
    name: "DataFlowExecutionResult",
    components: {
        AgentThinkingDialog
    },
    props: {
        tabName: String,
        items: Array,
        headers: Array,
        pdfBuffer: String,
        fileName: String,
        xmlContent: String,
        docxBuffer: String,
        xlsxBuffer: String,
        downloadFormat: String,
        nodeId: String,
        thinkingSteps: {
            type: Array,
            default: () => []
        },
        personaName: {
            type: String,
            default: ''
        }
    },
    data() {
        return {
            search: '',
            showThinkingDialog: false
        };
    },
    methods: {
        async downloadExecutionResult() {
            if (this.isPdfReport) {
                // Download PDF report
                const byteCharacters = atob(this.pdfBuffer);
                const byteNumbers = new Array(byteCharacters.length);
                for (let i = 0; i < byteCharacters.length; i++) {
                    byteNumbers[i] = byteCharacters.charCodeAt(i);
                }
                const byteArray = new Uint8Array(byteNumbers);
                const blob = new Blob([byteArray], { type: 'application/pdf' });
                const url = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = this.fileName || 'report.pdf';
                link.click();
                window.URL.revokeObjectURL(url);
            } else if (this.isDocxContent) {
                // Download DOCX document
                const byteCharacters = atob(this.docxBuffer);
                const byteNumbers = new Array(byteCharacters.length);
                for (let i = 0; i < byteCharacters.length; i++) {
                    byteNumbers[i] = byteCharacters.charCodeAt(i);
                }
                const byteArray = new Uint8Array(byteNumbers);
                const blob = new Blob([byteArray], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
                const url = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = this.fileName || 'agent_output.docx';
                link.click();
                window.URL.revokeObjectURL(url);
            } else if (this.isXmlContent) {
                // Download XML content
                const blob = new Blob([this.xmlContent], { type: 'application/xml' });
                const url = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = this.fileName || 'output.xml';
                link.click();
                window.URL.revokeObjectURL(url);
            } else if (this.xlsxBuffer) {
                // Download XLSX from buffer
                const byteCharacters = atob(this.xlsxBuffer);
                const byteNumbers = new Array(byteCharacters.length);
                for (let i = 0; i < byteCharacters.length; i++) {
                    byteNumbers[i] = byteCharacters.charCodeAt(i);
                }
                const byteArray = new Uint8Array(byteNumbers);
                const blob = new Blob([byteArray], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                const url = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = this.fileName || `${this.tabName}.xlsx`;
                link.click();
                window.URL.revokeObjectURL(url);
            } else if (this.downloadFormat && this.downloadFormat !== 'csv' && this.nodeId) {
                // For agent nodes with non-CSV formats (sql, parquet, etc.), download from filestore
                const { projectName, projectVersion, dataFlowName } = this.$store.state;
                const nodeData = {
                    id: this.nodeId,
                    type: 'agent',
                    props: { alias: this.tabName, downloadFormat: this.downloadFormat, fileName: this.fileName }
                };
                klcService.saveOutputNodeFile(projectName, projectVersion, dataFlowName, nodeData);
            } else {
                // Download CSV data (default)
                klcService.saveFileData(this.tabName, this.items, 'csv');
            }
        }
    },
    computed: {
        formattedHeaders() {
            return this.headers.map((x) => { return { title: x, key: x } });
        },
        isPdfReport() {
            return !!this.pdfBuffer;
        },
        isXmlContent() {
            return !!this.xmlContent;
        },
        isDocxContent() {
            return !!this.docxBuffer;
        },
        pdfDataUrl() {
            if (this.isPdfReport) {
                return `data:application/pdf;base64,${this.pdfBuffer}`;
            }
            return '';
        },
        downloadTooltipText() {
            return this.isPdfReport ? 'Download Report' : 'Download Execution Result';
        },
        hasThinkingSteps() {
            return this.thinkingSteps && this.thinkingSteps.length > 0;
        }
    }
};
</script>

<style lang="scss" scoped>
.download-btn {
    height: 55px;
    border: 1px solid;
    border-color: gray;
    font-size: 20px;
}

.thinking-btn {
    height: 55px;
    border: 1px solid;
    border-color: gray;
    font-size: 20px;
}

.xml-code-viewer {
    max-height: 800px;
    overflow: auto;
    background-color: #f5f5f5;
    border-radius: 4px;
    font-family: 'Courier New', Courier, monospace;
    font-size: 13px;
    line-height: 1.5;
    white-space: pre-wrap;
    word-wrap: break-word;
}
</style>