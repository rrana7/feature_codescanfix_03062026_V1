<template>
  <v-dialog v-model="showIntroDialog" persistent max-width="700px">
    <v-card>
      <v-card-title class="headline">
        <v-icon class="mr-2">mdi-database-search</v-icon>
        SQL Editor Features Guide
      </v-card-title>
      
      <v-card-text>
        <v-expansion-panels>
          <!-- Basic Features -->
          <v-expansion-panel>
            <v-expansion-panel-title>
              <v-icon class="mr-2">mdi-format-color-highlight</v-icon>
              Basic Editor Features
            </v-expansion-panel-title>
            <v-expansion-panel-text>
              <ul class="feature-list">
                <li><strong>Syntax Highlighting:</strong> SQL keywords, table names, and values are colored differently for better readability</li>
                <li><strong>Line Numbers:</strong> Each line is numbered for easy reference</li>
                <li><strong>Auto Indentation:</strong> Code is automatically formatted as you type</li>
                <li><strong>Dark Theme:</strong> Easy on the eyes with professional dark mode</li>
              </ul>
            </v-expansion-panel-text>
          </v-expansion-panel>

          <!-- Intelligent Coding -->
          <v-expansion-panel>
            <v-expansion-panel-title>
              <v-icon class="mr-2">mdi-lightbulb-outline</v-icon>
              Smart Coding Assistance
            </v-expansion-panel-title>
            <v-expansion-panel-text>
              <ul class="feature-list">
                <li><strong>Auto-completion:</strong> Press <kbd>Ctrl</kbd> + <kbd>Space</kbd> to see suggestions for:
                  <ul>
                    <li>SQL keywords (SELECT, FROM, WHERE, etc.)</li>
                    <li>Table names from your data</li>
                    <li>Column names from selected tables</li>
                  </ul>
                </li>
                <li><strong>Real-time Error Detection:</strong> Syntax errors are highlighted as you type</li>
                <li><strong>Parameter Hints:</strong> Get help with function parameters as you type</li>
              </ul>
            </v-expansion-panel-text>
          </v-expansion-panel>

          <!-- Navigation & Organization -->
          <v-expansion-panel>
            <v-expansion-panel-title>
              <v-icon class="mr-2">mdi-view-list</v-icon>
              Navigation & Organization
            </v-expansion-panel-title>
            <v-expansion-panel-text>
              <ul class="feature-list">
                <li><strong>Code Folding:</strong> Click the arrows in the margin to collapse/expand code blocks</li>
                <li><strong>Minimap:</strong> Quick overview of your code structure on the right side</li>
                <li><strong>Smooth Scrolling:</strong> Easy navigation through long queries</li>
              </ul>
            </v-expansion-panel-text>
          </v-expansion-panel>

          <!-- Keyboard Shortcuts -->
          <v-expansion-panel>
            <v-expansion-panel-title>
              <v-icon class="mr-2">mdi-keyboard</v-icon>
              Useful Keyboard Shortcuts
            </v-expansion-panel-title>
            <v-expansion-panel-text>
              <div class="shortcuts-grid">
                <div class="shortcut-item">
                  <kbd>Ctrl</kbd> + <kbd>Space</kbd>
                  <span>Show suggestions</span>
                </div>
                <div class="shortcut-item">
                  <kbd>Ctrl</kbd> + <kbd>F</kbd>
                  <span>Find in query</span>
                </div>
                <div class="shortcut-item">
                  <kbd>Ctrl</kbd> + <kbd>Z</kbd>
                  <span>Undo</span>
                </div>
                <div class="shortcut-item">
                  <kbd>Ctrl</kbd> + <kbd>Y</kbd>
                  <span>Redo</span>
                </div>
                <div class="shortcut-item">
                  <kbd>Ctrl</kbd> + <kbd>/</kbd>
                  <span>Toggle comment</span>
                </div>
              </div>
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>

        <v-alert
          class="mt-4"
          type="info"
          density="comfortable"
          variant="tonal"
        >
          💡 Pro Tip: Start typing your SQL query and use auto-completion to speed up your workflow!
        </v-alert>
      </v-card-text>

      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn @click="closeDialog">
          Got it!
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.feature-list {
  padding-left: 20px;
  margin: 0;
}

.feature-list li {
  margin-bottom: 8px;
}

.shortcuts-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 12px;
  margin-top: 8px;
}

.shortcut-item {
  display: flex;
  align-items: center;
  gap: 8px;
}

kbd {
  border: 1px solid #ddd;
  border-radius: 3px;
  padding: 2px 6px;
  font-size: 0.9em;
}
</style>

<script>
export default {
  name: 'DialogSQLEditorInfo',
  data() {
    return {
      showIntroDialog: false
    };
  },
  methods: {
    openInfoDialog() {
      this.showIntroDialog = true;
    },
    closeDialog() {
      this.showIntroDialog = false;
    }
  }
};
</script>
