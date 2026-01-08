// build.js - Simple Copy (No Minification)
const fs = require('fs');
const path = require('path');

function build() {
  console.log('🔨 Building react-native-meon-face-verification...\n');

  try {
    // Read source code
    const sourceCode = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
    console.log('✓ Source code read successfully');

    // Read version from package.json
    const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
    const version = packageJson.version;

    // Add license header
    const licenseHeader = `/**
 * react-native-meon-face-verification v${version}
 * Copyright (c) 2024 Dhananjay
 * Licensed under MIT
 * 
 * Face Verification SDK for React Native
 * https://github.com/devDhananjay/react-native-meon-face-verification
 */

`;

    const finalCode = licenseHeader + sourceCode;

    // Create dist folder
    if (!fs.existsSync('dist')) {
      fs.mkdirSync('dist');
    }

    // Write output
    fs.writeFileSync(path.join(__dirname, 'dist', 'index.js'), finalCode);

    console.log('✓ Code copied to dist/');
    console.log('\n✅ Build completed successfully!');
    console.log('━'.repeat(50));
    console.log(`📦 Output: dist/index.js`);
    console.log(`📊 Size: ${(finalCode.length / 1024).toFixed(2)} KB`);
    console.log('━'.repeat(50));
    console.log('\n✨ Ready to publish!\n');

  } catch (error) {
    console.error('\n❌ Build failed:', error.message);
    process.exit(1);
  }
}

build();