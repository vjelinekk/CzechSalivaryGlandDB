module.exports = {
    presets: [
        '@babel/preset-typescript',
        ['@babel/preset-env', { targets: { node: 'current' } }],
    ],
    overrides: [
        {
            // In .ts files a generic arrow function (<T>() => ...) is not JSX.
            exclude: /\.ts$/,
            presets: [['@babel/preset-react', { runtime: 'automatic' }]],
        },
    ],
}
