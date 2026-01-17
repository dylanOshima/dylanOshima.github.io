import { CleanWebpackPlugin } from "clean-webpack-plugin";
import CssMinimizerPlugin from "css-minimizer-webpack-plugin";
import MiniCssExtractPlugin from "mini-css-extract-plugin";
import path from "path";
import webpack from "webpack";
import HTMLPlugins from "./lib/html_build";

// in case you run into any ts errors when configuring devServer
import "webpack-dev-server";

const isDevMode = process.env.NODE_ENV !== "production";

const config: webpack.Configuration = {
  mode: isDevMode ? "development" : "production",
  entry: {
    blog: path.join(__dirname, "./src/js/blog"),
    index: path.join(__dirname, "./src/js/index"),
  },
  devtool: "inline-source-map",
  plugins: [
    new CleanWebpackPlugin(),
    new MiniCssExtractPlugin(),
    ...HTMLPlugins,
  ],
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: "ts-loader",
        exclude: /node_modules/,
      },
      {
        test: /\.css$/,
        use: [MiniCssExtractPlugin.loader, "css-loader"],
      },
    ],
  },
  resolve: {
    extensions: [".tsx", ".ts", ".js"],
  },
  output: {
    filename: "[name].js",
    path: path.resolve(__dirname, "public"),
  },
  optimization: {
    minimize: !isDevMode,
    minimizer: [new CssMinimizerPlugin()],
  },
};

export default config;
