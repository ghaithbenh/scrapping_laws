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
    
    console.log('Navigating to Orientation Law collection page...');
    await page.goto('https://www.pist.tn/collection/Loi%20d%27orientation?ln=en', {
      waitUntil: 'networkidle2',
      timeout: 60000
    });
    
    console.log('Page loaded, waiting for content...');
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    console.log('Looking for .latestadditionsbox table rows...');
    
    // First check if the element exists
    const hasLatestAdditions = await page.$('.latestadditionsbox');
    if (!hasLatestAdditions) {
      console.log('Warning: .latestadditionsbox not found, checking page structure...');
      
      // Debug: show what's actually on the page
      const pageStructure = await page.evaluate(() => {
        return {
          title: document.title,
          url: window.location.href,
          bodyStart: document.body.innerText.substring(0, 500),
          allClasses: [...new Set([...document.querySelectorAll('*')].map(el => el.className).filter(c => c))].slice(0, 20)
        };
      });
      
      console.log('Page structure:', pageStructure);
    }
    
    // Extract the table rows from .latestadditionsbox
    const tableRows = await page.evaluate(() => {
      const rows = [];
      const latestBox = document.querySelector('.latestadditionsbox');
      
      if (latestBox) {
        const trElements = latestBox.querySelectorAll('tr');
        console.log(`Found ${trElements.length} tr elements in .latestadditionsbox`);
        
        trElements.forEach((tr, index) => {
          const text = tr.innerText.trim();
          if (text.length > 0) {
            rows.push({
              rowNumber: index + 1,
              content: text,
              html: tr.outerHTML
            });
          }
        });
      } else {
        console.log('No .latestadditionsbox found');
        // Fallback: try to find any table rows
        const allTrs = document.querySelectorAll('tr');
        console.log(`Fallback: found ${allTrs.length} total tr elements`);
        
        allTrs.forEach((tr, index) => {
          const text = tr.innerText.trim();
          if (text.length > 10) { // Only meaningful content
            rows.push({
              rowNumber: index + 1,
              content: text,
              html: tr.outerHTML,
              source: 'fallback'
            });
          }
        });
      }
      
      return rows;
    });
    
    console.log(`\nFound ${tableRows.length} table rows`);
    
    if (tableRows.length === 0) {
      console.log('No table rows found. Taking screenshot for debugging...');
      await page.screenshot({ path: 'debug_orientation_laws.png', fullPage: true });
      console.log('Screenshot saved as debug_orientation_laws.png');
    } else {
      // Display what we found
      console.log('\n=== TABLE ROWS FROM .latestadditionsbox ===');
      tableRows.forEach((row) => {
        console.log(`\nRow ${row.rowNumber}:`);
        console.log(`Content: "${row.content.substring(0, 200)}${row.content.length > 200 ? '...' : ''}"`);
        if (row.source) console.log(`Source: ${row.source}`);
      });
      
      // Create timestamp for unique filename
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      
      // Save as JSON with full details
      const jsonFilename = `orientation_laws_detailed_${timestamp}.json`;
      fs.writeFileSync(jsonFilename, JSON.stringify(tableRows, null, 2));
      
      // Save as simple array (just the content)
      const simpleJsonFilename = `orientation_laws_simple_${timestamp}.json`;
      const simpleContent = tableRows.map(row => row.content);
      fs.writeFileSync(simpleJsonFilename, JSON.stringify(simpleContent, null, 2));
      
      // Save as text file
      const txtFilename = `orientation_laws_${timestamp}.txt`;
      const textContent = tableRows.map((row) => 
        `=== ROW ${row.rowNumber} ===\n${row.content}`
      ).join('\n\n');
      fs.writeFileSync(txtFilename, textContent);
      
      console.log(`\n=== SCRAPING COMPLETE ===`);
      console.log(`Successfully extracted ${tableRows.length} table rows from .latestadditionsbox`);
      console.log(`Files created:`);
      console.log(`- ${jsonFilename} (detailed with row numbers and HTML)`);
      console.log(`- ${simpleJsonFilename} (simple array of content)`);
      console.log(`- ${txtFilename} (readable text format)`);
      
      // Take a screenshot for reference
      await page.screenshot({ path: `orientation_laws_page_${timestamp}.png`, fullPage: true });
      console.log(`- orientation_laws_page_${timestamp}.png (screenshot)`);
    }
    
    console.log('\nBrowser will close in 3 seconds...');
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    await browser.close();
    console.log('Browser closed successfully');
    
  } catch (error) {
    console.error('Error occurred:', error);
    console.error('Stack trace:', error.stack);
    process.exit(1);
  }
})();