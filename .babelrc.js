const { ENV = 'dev' } = process.env;

module.exports = api => {
    // TODO: configure .babelrc caching
    api.cache(false);

    const presets = [['@babel/preset-env', { targets: 'last 5 years and not dead' }]];
    const plugins = [['search-and-replace', { rules: getSearchAndReplaceRules() }]];

    return {
        presets,
        plugins,
    };
};

function getSearchAndReplaceRules() {
    const { author, contributors } = require('./package.json');
    const version = require('./version.js');

    const values = {
        VERSION: version,
        AUTHOR: author,
        CONTRIBUTORS: contributors.join(', '),
        ENV,
    };

    return Object.keys(values).map(key => ({
        search: RegExp(`<@${key}@>`),
        replace: values[key],
    }));
}
