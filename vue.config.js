const path = require('path');
const webpack = require('webpack');
const { defineConfig } = require('@vue/cli-service');

const MonacoEditorPlugin = require('monaco-editor-webpack-plugin')

// Load environment variables
require('dotenv').config(); 

module.exports = defineConfig({
    runtimeCompiler: true,
    lintOnSave: false,
    transpileDependencies: [
        'vuetify'
    ],
    pluginOptions: {
        vuetify: {}
    },
    outputDir: path.resolve(__dirname, './build/public'),
    productionSourceMap: false,
    publicPath: '/',
    devServer: {
        proxy: {
            '^/api': {
                target: process.env.VUE_PROXY_TARGET,
                changeOrigin: true,
                logLevel: 'debug',
                pathRewrite: {
                    '^/api': '/api'
                },
            }
        }
    },
    configureWebpack: {
        devtool: false,
        output: {
            globalObject: 'self',
        },
        plugins: [
            new webpack.DefinePlugin({
                '__VUE_PROD_HYDRATION_MISMATCH_DETAILS__': JSON.stringify(false),
            }),
            new MonacoEditorPlugin({
                languages: ['sql', 'javascript', 'typescript', 'json', 'html', 'css', 'python'],
                features: [
                    'find',
                    'folding',
                    'format',
                    'hover',
                    'suggest',
                    'snippets',
                    'wordHighlighter',
                    'bracketMatching',
                    'contextmenu'
                ],
                // Fix worker loading issues
                filename: 'static/[name].worker.js',
                publicPath: '/',
                globalAPI: false
            })
        ]
    },
    chainWebpack: config => {
        config.plugin('define').tap(definitions => {
            Object.assign(definitions[0], {
                '__VUE_PROD_HYDRATION_MISMATCH_DETAILS__': JSON.stringify(false)
            });
            return definitions;
        });
    }
});