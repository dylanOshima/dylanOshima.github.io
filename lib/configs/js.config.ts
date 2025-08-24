import path from "path";
import { Configuration } from "webpack";

export default function (
  outputPath: string,
  entry: Configuration["entry"],
  isDevMode = false,
): Configuration {
  return {
    mode: isDevMode ? "development" : "production",
    devtool: "inline-source-map",
    entry,
    module: {
      rules: [
        {
          test: /\.(ts|tsx)$/,
          enforce: "pre",
          use: [
            {
              loader: require.resolve("eslint-loader"),
              options: {
                eslintPath: require.resolve("eslint"),
              },
            },
          ],
          exclude: /node_modules/,
        },
        {
          test: /\.tsx?$/,
          use: {
            loader: "ts-loader",
            options: {
              transpileOnly: true,
              configFile: path.resolve(
                __dirname,
                "../../tsconfig.json",
              ),
            },
          },
          exclude: /node_modules/,
        },
      ],
    },
    resolve: {
      extensions: [".tsx", ".ts", ".js"],
    },
    output: {
      filename: "[name].js",
      path: path.resolve(outputPath),
    },
    optimization: {
      minimize: !isDevMode,
    },
  };
}
