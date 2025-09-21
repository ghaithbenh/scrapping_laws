const fs = require('fs');
const puppeteer = require('puppeteer');

(async () => {
  try {
    console.log('Launching browser...');
    const browser = await puppeteer.launch({ 
      headless: false, // Set to true if you don't want to see the browser
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
      defaultViewport: { width: 1280, height: 720 }
    });
    
    const page = await browser.newPage();
    page.setDefaultNavigationTimeout(60000);
    
    console.log('Navigating to Constitutional Law search page...');
    await page.goto('https://www.pist.tn/search?cc=Loi+Constitutionnelle&ln=en&jrec=11', {
      waitUntil: 'networkidle2',
      timeout: 60000
    });
    
    console.log('Page loaded, waiting for content...');
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    console.log('Extracting all table rows...');
    
    // Extract all tr elements from the page
    const allTableRows = await page.evaluate(() => {
      const rows = [];
      const trElements = document.querySelectorAll('tr');
      
      trElements.forEach((tr, index) => {
        const text = tr.innerText.trim();
        if (text.length > 0) { // Only include rows with content
          rows.push({
            index: index + 1,
            content: text
          });
        }
      });
      
      return rows;
    });
    
    console.log(`Found ${allTableRows.length} table rows with content`);
    
    // Show what we found
    console.log('\n=== TABLE ROWS FOUND ===');
    allTableRows.forEach((row, i) => {
      console.log(`\nRow ${row.index}:`);
      console.log(`"${row.content.substring(0, 200)}${row.content.length > 200 ? '...' : ''}"`);
    });
    
    // Create timestamp for unique filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    
    // Save as JSON
    const jsonFilename = `constitutional_law_trs_${timestamp}.json`;
    fs.writeFileSync(jsonFilename, JSON.stringify(allTableRows, null, 2));
    
    // Save as simple text file (just the content)
    const txtFilename = `constitutional_law_trs_${timestamp}.txt`;
    const textContent = allTableRows.map((row, i) => 
      `=== ROW ${row.index} ===\n${row.content}`
    ).join('\n\n');
    fs.writeFileSync(txtFilename, textContent);
    
    // Save just the content as array (like your original format)
    const simpleJsonFilename = `constitutional_law_simple_${timestamp}.json`;
    const simpleContent = allTableRows.map(row => row.content);
    fs.writeFileSync(simpleJsonFilename, JSON.stringify(simpleContent, null, 2));
    
    console.log(`\n=== SCRAPING COMPLETE ===`);
    console.log(`Found and saved ${allTableRows.length} table rows`);
    console.log(`Files created:`);
    console.log(`- ${jsonFilename} (detailed with row numbers)`);
    console.log(`- ${txtFilename} (readable text format)`);
    console.log(`- ${simpleJsonFilename} (simple array like your original)`);
    
    // Take a screenshot for reference
    await page.screenshot({ path: `constitutional_page_${timestamp}.png`, fullPage: true });
    console.log(`- constitutional_page_${timestamp}.png (screenshot)`);
    
    await browser.close();
    console.log('Browser closed successfully');
    
  } catch (error) {
    console.error('Error occurred:', error);
    console.error('Stack trace:', error.stack);
    process.exit(1);
  }
})();