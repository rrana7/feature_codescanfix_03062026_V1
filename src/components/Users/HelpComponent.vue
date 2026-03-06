<template>
  <v-container class="py-4">
    <v-row align="center" class="mb-6">
      <v-col cols="12" md="6">
        <h1 class="display-2">Help Center</h1>
        <p class="subheading">Find help for your account, features, and more.</p>
      </v-col>
    </v-row>

    <v-row justify="center" v-show="currentView === 'cards'">
      <v-col cols="12" md="6" v-for="card in filteredCards" :key="card.title">
        <v-card
          @click="showDetail(card)"
          class="hoverable"
          style="cursor: pointer; transition: transform 0.3s ease-out; height: 100px"
          elevation="2"
        >
          <v-card-title>{{ card.title }}</v-card-title>
          <v-card-subtitle>{{ card.subtitle }}</v-card-subtitle>
        </v-card>
      </v-col>
    </v-row>

    <v-row v-show="currentView === 'detail'">
      <v-col cols="12">
        <v-btn @click="goBack" outlined class="mb-4">
          Back
        </v-btn>
        <div class="mt-4" v-if="selectedTitle === 'Documentation'">
          <v-sheet class="mb-4" style="padding: 20px">
            <h2>Documentation</h2>

            <v-expansion-panels class="mt-6" focusable>
              <v-expansion-panel class="mt-4"
                v-for="(section, index) in documentationSections" 
                :key="index">
                <v-expansion-panel-title>{{ section.title }}</v-expansion-panel-title>
                <v-expansion-panel-text class="mt-4">
                  <div class="mt-4" v-if="section.description">
                    <span v-html="section.description"></span>
                  </div>
                  <div class="mt-4" v-for="(step, stepIndex) in section.steps" :key="stepIndex">
                    <div v-if="section.title === 'List of Nodes' || section.title === 'Dataflow Actions'" class="doc-section">
                      <v-icon class="icon-image">{{ step.icon }}</v-icon>
                      <strong>{{ step.name }}:</strong><br> 
                      <span v-html="step.description"></span>
                    </div>
                    <div v-else>
                      <strong>Step {{ stepIndex + 1 }}:</strong> {{ step.description }}<br>
                      <template v-if="Array.isArray(step.images)">
                        <div class="flex-images">
                          <img v-for="(image, imgIndex) in (isLightTheme ? step.imagesLgtTheme : step.images)" :key="imgIndex"
                               :src="image"
                               style="max-width: 50%; height: 300px; margin-top: 10px; margin-left: 30px;"/>
                        </div>
                      </template>
                      <img v-else :src="isLightTheme ? step.imageLgtTheme || step.image : step.image" style="max-width: 100%; height: auto; margin-top: 10px;">
                    </div>
                  </div>
                </v-expansion-panel-text>
              </v-expansion-panel>
            </v-expansion-panels>
          </v-sheet>
        </div>

        <div class="mt-4" v-if="selectedTitle === 'FAQs'">
          <v-sheet class="mb-4" style="padding: 20px">
            <h2 class="mb-6">Frequently Asked Questions</h2>

            <div class="faq-section" v-for="faq in faqs" :key="faq.question">
              <strong>Q: {{ faq.question }}</strong><br>
              A: {{ faq.answer }}
              <br><br>
            </div>
          </v-sheet>
        </div>
      </v-col>
    </v-row>
  </v-container>
</template>

<script>

import helpDocumentation from '@/data/helpDocumentation.json';
import helpFAQs from '@/data/helpFAQs.json';

export default {
  data() {
    return {
      searchQuery: "",
      currentView: 'cards',
      cards: [
        {
          title: 'Documentation',
          subtitle: 'Find detailed information on how to use KLC.',
        },
        {
          title: 'FAQs',
          subtitle: 'Get answers to frequently asked questions.',
        }
      ],
      selectedTitle: '',
      documentationSections: helpDocumentation,
      faqs: helpFAQs
    };
  },
  computed: {
    filteredCards() {
      return this.cards.filter(card =>
        card.title.toLowerCase().includes(this.searchQuery.toLowerCase()) ||
        card.subtitle.toLowerCase().includes(this.searchQuery.toLowerCase())
      );
    },
    isLightTheme() {
      return this.$vuetify.theme.name === 'light';
    }
  },
  methods: {
    showDetail(card) {
      this.selectedTitle = card.title;
      this.currentView = 'detail';
    },
    goBack() {
      this.currentView = 'cards';
    }
  },
};
</script>

<style scoped>
.v-container {
  max-width: 1200px;
}
h1 {
  font-size: 36px;
}
.subheading {
  font-size: 18px;
  color: #666;
}
.v-text-field {
  margin-top: 20px;
}
.hoverable:hover {
  transform: scale(1.05);
  margin-bottom: 10px;
}
.icon-image {
  width: 30px;
  height: 30px;
  margin-right: 10px;
  vertical-align: middle;
}
.doc-section {
  margin-bottom: 20px;
  padding: 20px;
  border-radius: 8px;
}
.sub-header {
  margin-top: 20px;
  margin-bottom: 20px;
}
.faq-section {
  margin-bottom: 15px;
}
v-sheet {
  padding: 20px !important;
  background-color: #ffffff;
  border-radius: 8px;
}
v-btn {
  color: #1976D2;
}
.flex-images {
  display: flex;
  /* justify-content: space-between; */
}
</style>
