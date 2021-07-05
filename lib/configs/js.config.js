const path = require('path');

module.exports = (outputPath, entry, isDevMode=false) => {
  return {
    mode: isDevMode ? 'development' : 'production',
    devtool: 'inline-source-map',
    entry,
    module: {
      rules: [
        {
          test: /\.(ts|tsx)$/,
          enforce: 'pre',
          use: [
            {
              loader: require.resolve('eslint-loader'),
              options: {
                eslintPath: require.resolve('eslint'),
              },
            },
          ],
          exclude: /node_modules/,
        },
        {
          test: /\.tsx?$/,
          use: 'ts-loader',
          exclude: /node_modules/,
        },
      ],
    },
    resolve: {
      extensions: [ '.tsx', '.ts', '.js' ],
    },
    output: {
      filename: '[name].js',
      path: path.resolve(outputPath),
    },
    optimization: {
      minimize: !isDevMode,
    },
  };
}