<template>
  <v-container fluid>
    <v-row>
      <v-col cols="12">
        <v-card elevation="2">
          <v-card-title class="text-h5 primary white--text">
            <v-icon left color="white">mdi-file-swap</v-icon>
            Fabric Notebook to Visual Flow Converter
          </v-card-title>

          <v-card-text class="pt-6">
            <!-- Service Status -->
            <v-alert
              v-if="serviceStatus"
              :type="serviceStatus.available ? 'success' : 'warning'"
              dense
              class="mb-4"
            >
              <strong>Service Status:</strong> 
              {{ serviceStatus.available ? 'Available' : 'Bedrock Not Configured' }}
              <span v-if="serviceStatus.available" class="ml-2">
                (Max file size: {{ serviceStatus.maxFileSize }})
              </span>
            </v-alert>

            <!-- File Upload Area -->
            <v-card outlined class="mb-4">
              <v-card-text>
                <v-file-input
                  v-model="selectedFile"
                  label="Select Fabric Notebook (.py file)"
                  accept=".py,.ipynb"
                  prepend-icon="mdi-file-code"
                  show-size
                  :loading="isUploading"
                  :disabled="isUploading"
                  @change="onFileSelected"
                >
                  <template v-slot:selection="{ text }">
                    <v-chip small label color="primary">
                      {{ text }}
                    </v-chip>
                  </template>
                </v-file-input>

                <v-divider class="my-4"></v-divider>

                <!-- Conversion Options -->
                <v-row dense>
                  <v-col cols="12" md="4">
                    <v-select
                      v-model="conversionOptions.targetStorage"
                      :items="storageTypes"
                      label="Target Storage"
                      dense
                      outlined
                    ></v-select>
                  </v-col>
                  <v-col cols="12" md="4">
                    <v-checkbox
                      v-model="conversionOptions.preserveComments"
                      label="Preserve Comments"
                      dense
                    ></v-checkbox>
                  </v-col>
                  <v-col cols="12" md="4">
                    <v-checkbox
                      v-model="conversionOptions.includeSparkInit"
                      label="Include Spark Init"
                      dense
                    ></v-checkbox>
                  </v-col>
                </v-row>
              </v-card-text>

              <v-card-actions>
                <v-btn
                  color="info"
                  :disabled="!selectedFile || isUploading"
                  :loading="isDetecting"
                  @click="detectNotebook"
                >
                  <v-icon left>mdi-magnify</v-icon>
                  Detect Fabric Notebook
                </v-btn>
                <v-spacer></v-spacer>
                <v-btn
                  color="primary"
                  :disabled="!selectedFile || isUploading"
                  :loading="isConverting"
                  @click="convertNotebook"
                >
                  <v-icon left>mdi-file-swap</v-icon>
                  Convert to Visual Flow
                </v-btn>
              </v-card-actions>
            </v-card>

            <!-- Detection Results -->
            <v-expand-transition>
              <v-card v-if="detectionResult" outlined class="mb-4">
                <v-card-title class="subtitle-1">
                  <v-icon left :color="detectionResult.detection.isFabricNotebook ? 'success' : 'warning'">
                    {{ detectionResult.detection.isFabricNotebook ? 'mdi-check-circle' : 'mdi-alert-circle' }}
                  </v-icon>
                  Detection Results
                </v-card-title>
                <v-card-text>
                  <v-simple-table dense>
                    <tbody>
                      <tr>
                        <td><strong>Is Fabric Notebook:</strong></td>
                        <td>
                          <v-chip 
                            small 
                            :color="detectionResult.detection.isFabricNotebook ? 'success' : 'error'"
                            text-color="white"
                          >
                            {{ detectionResult.detection.isFabricNotebook ? 'YES' : 'NO' }}
                          </v-chip>
                        </td>
                      </tr>
                      <tr>
                        <td><strong>Confidence:</strong></td>
                        <td>{{ detectionResult.detection.confidence }}</td>
                      </tr>
                      <tr>
                        <td><strong>Score:</strong></td>
                        <td>{{ detectionResult.detection.score }}</td>
                      </tr>
                      <tr v-if="detectionResult.detection.details">
                        <td><strong>Metadata Blocks:</strong></td>
                        <td>{{ detectionResult.detection.details.metadataBlocks }}</td>
                      </tr>
                      <tr v-if="detectionResult.detection.details">
                        <td><strong>Cell Blocks:</strong></td>
                        <td>{{ detectionResult.detection.details.cellBlocks }}</td>
                      </tr>
                      <tr v-if="detectionResult.detection.details">
                        <td><strong>Has Lakehouse Ops:</strong></td>
                        <td>{{ detectionResult.detection.details.hasLakehouseOps ? 'Yes' : 'No' }}</td>
                      </tr>
                    </tbody>
                  </v-simple-table>
                  
                  <v-chip-group class="mt-2">
                    <v-chip 
                      v-for="indicator in detectionResult.detection.indicators" 
                      :key="indicator"
                      x-small
                      outlined
                    >
                      {{ indicator }}
                    </v-chip>
                  </v-chip-group>
                </v-card-text>
              </v-card>
            </v-expand-transition>

            <!-- Conversion Results -->
            <v-expand-transition>
              <v-card v-if="conversionResult && conversionResult.success" outlined color="success lighten-5">
                <v-card-title class="subtitle-1 success--text">
                  <v-icon left color="success">mdi-check-circle</v-icon>
                  Conversion Successful!
                </v-card-title>
                <v-card-text>
                  <v-simple-table dense>
                    <tbody>
                      <tr>
                        <td><strong>Original File:</strong></td>
                        <td>{{ conversionResult.fileName }}</td>
                      </tr>
                      <tr>
                        <td><strong>Converted File:</strong></td>
                        <td>{{ conversionResult.outputFileName }}</td>
                      </tr>
                      <tr>
                        <td><strong>Size Reduction:</strong></td>
                        <td>
                          {{ ((1 - conversionResult.conversion.convertedSize / conversionResult.conversion.originalSize) * 100).toFixed(1) }}%
                        </td>
                      </tr>
                    </tbody>
                  </v-simple-table>
                </v-card-text>
                <v-card-actions>
                  <v-spacer></v-spacer>
                  <v-btn color="success" @click="downloadConvertedFile">
                    <v-icon left>mdi-download</v-icon>
                    Download Converted File
                  </v-btn>
                </v-card-actions>
              </v-card>
            </v-expand-transition>

            <!-- Error Display -->
            <v-alert v-if="errorMessage" type="error" dismissible @input="errorMessage = null" class="mt-4">
              {{ errorMessage }}
            </v-alert>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>

<script>
import axios from 'axios';

export default {
  name: 'FabricNotebookConverter',
  
  data() {
    return {
      selectedFile: null,
      serviceStatus: null,
      detectionResult: null,
      conversionResult: null,
      errorMessage: null,
      isDetecting: false,
      isConverting: false,
      isUploading: false,
      conversionOptions: {
        targetStorage: 's3',
        preserveComments: true,
        includeSparkInit: true
      },
      storageTypes: [
        { text: 'AWS S3', value: 's3' },
        { text: 'HDFS', value: 'hdfs' },
        { text: 'Local File System', value: 'local' },
        { text: 'Azure Blob Storage', value: 'azure' }
      ]
    };
  },

  mounted() {
    this.checkServiceStatus();
  },

  methods: {
    async checkServiceStatus() {
      try {
        const response = await axios.get('/api/fabric-conversion/status');
        this.serviceStatus = response.data;
      } catch (error) {
        console.error('Error checking service status:', error);
        this.errorMessage = 'Failed to check service status';
      }
    },

    onFileSelected() {
      // Reset previous results when new file is selected
      this.detectionResult = null;
      this.conversionResult = null;
      this.errorMessage = null;
    },

    async detectNotebook() {
      if (!this.selectedFile) return;

      this.isDetecting = true;
      this.errorMessage = null;
      this.detectionResult = null;

      try {
        const formData = new FormData();
        formData.append('file', this.selectedFile);

        const response = await axios.post('/api/fabric-conversion/detect', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });

        this.detectionResult = response.data;

      } catch (error) {
        console.error('Detection error:', error);
        this.errorMessage = error.response?.data?.error || 'Failed to detect Fabric notebook';
      } finally {
        this.isDetecting = false;
      }
    },

    async convertNotebook() {
      if (!this.selectedFile) return;

      this.isConverting = true;
      this.errorMessage = null;
      this.conversionResult = null;

      try {
        const formData = new FormData();
        formData.append('file', this.selectedFile);
        formData.append('targetStorage', this.conversionOptions.targetStorage);
        formData.append('preserveComments', this.conversionOptions.preserveComments);
        formData.append('includeSparkInit', this.conversionOptions.includeSparkInit);

        const response = await axios.post('/api/fabric-conversion/convert', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });

        this.conversionResult = response.data;
        this.detectionResult = { detection: response.data.detection };

      } catch (error) {
        console.error('Conversion error:', error);
        this.errorMessage = error.response?.data?.error || 'Failed to convert Fabric notebook';
      } finally {
        this.isConverting = false;
      }
    },

    async downloadConvertedFile() {
      if (!this.conversionResult?.downloadPath) return;

      try {
        window.open(this.conversionResult.downloadPath, '_blank');
      } catch (error) {
        console.error('Download error:', error);
        this.errorMessage = 'Failed to download converted file';
      }
    }
  }
};
</script>

<style scoped>
.v-card {
  border-radius: 8px;
}
</style>
