const {
  getFileExtension,
  getFileName,
} = require('../util/fileAccess');
const config = require('../configs/site.config.js');

const FileTree = require('../DataStructures/Tree');
const HTMLNode = require('../DataStructures/HTMLNode');
const HBSNode = require('../DataStructures/HBSNode');
const JSNode = require('../DataStructures/JSNode');
const MDNode = require('../DataStructures/MDNode');

function instantiateNode(srcPath) {
  const extension = getFileExtension(srcPath);
  const fileName  = getFileName(srcPath, extension);
  switch (extension) {
    case '.js':
    case '.ts':
    case '.tsx':
      return new JSNode(srcPath, fileName, extension);
    case '.html':
      return new HTMLNode(srcPath, fileName, extension);
    case '.hbs':
      return new HBSNode(srcPath, fileName, extension);
    case '.md':
      return new MDNode(srcPath, fileName, extension);
    default:
      return new FileTree(srcPath, fileName, extension);
  }
}

function buildTreeRec(path, parentNode, depSet) {
  // Build node
  const depTree = instantiateNode(path);;
  if(parentNode != null) {
    parentNode.children.push(depTree);
  }
  // Recurse through child dependencies
  try {
    const childDeps = depTree.fetchChildDependencies();
    childDeps.map(childPath => {
      if(!depSet.has(childPath)) {
        depSet.add(childPath);
        buildTreeRec(childPath, depTree, depSet);
      }
    });
  } catch(err) {
    console.warn(`Unable to fetch children of ${path}...\n`, err, '\n');
  }
  return depTree;
}

function render(node, outputDir) {
  node.render(outputDir);
  node.children.map(child => render(child, outputDir));
}

function build(node, outputDir) {
  node.build(outputDir);
  node.children.map(child => build(child, outputDir));
}

function run(entryPoint, outputPath) {
  // 1. Initialize FileTree
  console.log('\n****** INITIALIZING FILE TREE');
  const depSet = new Set([entryPoint]);
  const rootNode = buildTreeRec(entryPoint, null, depSet);

  if(config.debug) {
    console.log('\nDependencies:\n', depSet, '\n');
    console.log('File Tree:\n');
    rootNode.printPath();
    console.log('\n');
  }

  // 2. Update fileContents
  console.log('\n****** BUILDING FILES');
  build(rootNode, outputPath);

  // 3. Render
  console.log('\n****** RENDERING FILES');
  render(rootNode, outputPath);

  console.log('\n****** BUILD COMPLETE');
}

// Rendering
run(
  config.entryPoint,
  config.outputDir
);


// Find the dependencies

// Handle the dependencies
