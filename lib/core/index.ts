import config from "../configs/site.config";

import { getFileExtension, getFileName } from "../util/fileAccess";

import HBSNode from "../DataStructures/HBSNode";
import HTMLNode from "../DataStructures/HTMLNode";
import JSNode from "../DataStructures/JSNode";
import MDNode from "../DataStructures/MDNode";
import { FileTree } from "../DataStructures/Tree";

function instantiateNode(srcPath: string): FileTree {
  const extension = getFileExtension(srcPath);
  const fileName = getFileName(srcPath, extension);

  switch (extension) {
    case ".js":
    case ".ts":
    case ".tsx":
      return new JSNode(srcPath, fileName, extension);
    case ".html":
      return new HTMLNode(srcPath, fileName, extension);
    case ".hbs":
      return new HBSNode(srcPath, fileName, extension);
    case ".md":
      return new MDNode(srcPath, fileName, extension);
    default:
      return new FileTree(srcPath, fileName, extension);
  }
}

function buildTreeRec(
  path: string,
  parentNode: FileTree | null,
  depSet: Set<string>,
): FileTree {
  // Build node
  const depTree = instantiateNode(path);
  if (parentNode != null) {
    parentNode.children.push(depTree);
  }

  // Recurse through child dependencies
  try {
    const childDeps = depTree.fetchChildDependencies();
    childDeps.forEach((childPath: string) => {
      if (!depSet.has(childPath)) {
        depSet.add(childPath);
        buildTreeRec(childPath, depTree, depSet);
      }
    });
  } catch (err) {
    console.warn(
      `Unable to fetch children of ${path}...\n`,
      err,
      "\n",
    );
  }

  return depTree;
}

function render(node: FileTree, outputDir: string): void {
  node.render(outputDir);
  node.children.forEach((child: FileTree) =>
    render(child, outputDir),
  );
}

function build(node: FileTree, outputDir: string): void {
  node.build(outputDir);
  node.children.forEach((child: FileTree) => build(child, outputDir));
}

function run(entryPoint: string, outputPath: string): void {
  // 1. Initialize FileTree
  console.log("\n****** INITIALIZING FILE TREE");
  const depSet = new Set([entryPoint]);
  const rootNode = buildTreeRec(entryPoint, null, depSet);

  if (config.debug) {
    console.log("\nDependencies:\n", depSet, "\n");
    console.log("File Tree:\n");
    rootNode.printPath();
    console.log("\n");
  }

  // 2. Update fileContents
  console.log("\n****** BUILDING FILES");
  build(rootNode, outputPath);

  // 3. Render
  console.log("\n****** RENDERING FILES");
  render(rootNode, outputPath);

  console.log("\n****** BUILD COMPLETE");
}

// Rendering
run(config.entryPoint, config.outputDir);
