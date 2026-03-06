import { createApp } from "vue";
import App from "./App.vue";
import router from "./router";
import store from "./store";
import vuetify from "./plugins/vuetify";
import { loadFonts } from "./plugins/webfontloader";
import hljs from 'highlight.js/lib/core';
import sql from 'highlight.js/lib/languages/sql';
import hljsVuePlugin from "@highlightjs/vue-plugin";

loadFonts();

// Add code syntax formatting
hljs.registerLanguage('sql', sql);

createApp(App).use(router).use(store).use(vuetify).use(hljsVuePlugin).mount("#app");