const babel = require('@rollup/plugin-babel');
const commonjs = require('@rollup/plugin-commonjs');
const pluginNodeResolve = require('@rollup/plugin-node-resolve');
const typescript = require('@rollup/plugin-typescript');

const terser = require('@rollup/plugin-terser');

const fs = require('fs');
const path = require('path');

const { author, contributors } = require('./package.json');
const version = require('./version.js');

const bannerPath = path.join(__dirname, 'banner.js');
const injectorPath = path.join(__dirname, 'injector.js');
const bannerConfig = {
    version,
    author: [author, ...contributors].join(', '),
};

const extensions = ['.js', '.ts'];
const { ENV = 'dev' } = process.env;

const pluginTerser = terser({
    output: {
        comments: false,
    },
});

module.exports = {
    input: 'src/index.ts',
    output: {
        file: 'dist/TW_Calc.user.js',
        format: 'iife',
        sourcemap: false,
    },
    plugins: [
        pluginNodeResolve.nodeResolve({
            browser: true,
            extensions,
        }),
        // `include` is spelled out explicitly (rather than left to the plugin's default
        // `*.ts+(|x)` extglob) because picomatch >=2.3.2 no longer matches that pattern
        // against plain .ts files, which silently drops TS compilation from the pipeline.
        // See https://github.com/micromatch/picomatch/issues (POSIX character class fix regression).
        typescript({
            sourceMap: false,
            tsconfig: 'tsconfig.json',
            include: ['*.ts', '*.tsx', '**/*.ts', '**/*.tsx'],
        }),
        commonjs({
            include: /node_modules/,
            // the default (true) wraps every module in a function, which made the script 25% bigger
            strictRequires: 'auto',
        }),
        babel.babel({ babelHelpers: 'bundled', extensions, exclude: /node_modules/ }),
        ...(ENV !== 'test' ? [injector()] : []),
        ...(ENV === 'prod' ? [pluginTerser] : []),
        ...(ENV !== 'test' ? [banner()] : []),
    ],
};

// Greasemonkey needs the script to run in the page's context to see the game globals.
// https://stackoverflow.com/questions/13485122/accessing-variables-from-greasemonkey-to-page-vice-versa/13485650#13485650
function injector() {
    return {
        name: 'injector',
        renderChunk(code) {
            let injector = fs.readFileSync(injectorPath, { flat: 'r', encoding: 'utf8' });
            return `var TWCalcJS = function() {${code}};\n${injector}`;
        },
    };
}

function banner() {
    return {
        name: 'banner',
        renderChunk(code) {
            return `${getBannerText()}\n${code}`;
        },
    };

    function getBannerText() {
        let banner = fs.readFileSync(bannerPath, { flag: 'r', encoding: 'utf8' });
        // Fill each userscript metadata placeholder from the current build.
        for (const key in bannerConfig) {
            banner = banner.replace(new RegExp(`%%${key.toUpperCase()}%%`), bannerConfig[key]);
        }
        return banner;
    }
}
