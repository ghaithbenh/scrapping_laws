const fs = require('fs');
const puppeteer = require('puppeteer');

(async () => {
  try {
    console.log('Launching browser...');
    const browser = await puppeteer.launch({ 
      headless: true, // Set to false if you want to see the browser
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
      defaultViewport: { width: 1280, height: 720 }
    });
    
    const page = await browser.newPage();
    
    // Set a user agent to avoid being blocked
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    
    const allResults = new Set();
    let currentPage = 1;
    let totalProcessed = 0;
    const resultsPerPage = 50; // Based on your URL parameter rg=50
    const maxResults = 2000;
    
    console.log('Starting to scrape Tunisian laws...');
    
    while (allResults.size < maxResults && currentPage <= 200) { // Safety limit of 200 pages
      const startRecord = ((currentPage - 1) * resultsPerPage) + 1;
      const url = `https://www.pist.tn/search?p=&cc=Loi&f=&sf=&so=d&of=hb&rg=${resultsPerPage}&as=0&ln=en&p1=&p2=&p3=&f1=&f2=&f3=&m1=&m2=&m3=&op1=&op2=&sc=0&d1y=0&d1m=0&d1d=0&d2y=0&d2m=0&d2d=0&dt=&jrec=${startRecord}`;
      
      console.log(`\n--- Page ${currentPage} (Records ${startRecord}-${startRecord + resultsPerPage - 1}) ---`);
      console.log(`URL: ${url}`);
      
      try {
        await page.goto(url, { 
          waitUntil: 'networkidle2',
          timeout: 30000 
        });
        
        // Wait for content to load
        await new Promise(resolve => setTimeout(resolve, 3000));
        
        // Extract all strong elements (law titles and references)
        const pageResults = await page.evaluate(() => {
          const results = [];
          const strongElements = document.querySelectorAll('strong');
          
          strongElements.forEach(element => {
            const text = element.innerText.trim();
            // Filter out navigation elements and keep meaningful law content
            if (text.length > 10 && 
                !text.includes('External link') && 
                !text.match(/^\d+,?\d*$/) && // Skip pure numbers like "9,936"
                (text.includes('قانون') || // Arabic for "law"
                 text.includes('Loi') ||   // French for "law"
                 text.includes('Décret') || // Decree
                 text.includes('Arrêté') || // Decision
                 text.includes('لسنة') ||   // Arabic for "year"
                 text.includes('مؤرخ'))) {   // Arabic for "dated"
              results.push(text);
            }
          });
          
          return results;
        });
        
        console.log(`Found ${pageResults.length} law references on this page`);
        
        // Add to our collection
        pageResults.forEach(result => allResults.add(result));
        totalProcessed += pageResults.length;
        
        console.log(`Total unique laws collected: ${allResults.size}`);
        console.log(`Total processed: ${totalProcessed}`);
        
        // Check if we've reached our target or if no more results
        if (allResults.size >= maxResults) {
          console.log(`Reached target of ${maxResults} laws!`);
          break;
        }
        
        if (pageResults.length === 0) {
          console.log('No more results found. Ending scrape.');
          break;
        }
        
        // Show sample of what we found
        if (pageResults.length > 0) {
          console.log('Sample from this page:');
          pageResults.slice(0, 3).forEach((item, i) => {
            console.log(`  ${i + 1}: ${item.substring(0, 100)}...`);
          });
        }
        
        currentPage++;
        
        // Small delay between requests to be respectful
        await new Promise(resolve => setTimeout(resolve, 2000));
        
      } catch (error) {
        console.error(`Error on page ${currentPage}:`, error.message);
        console.log('Trying to continue with next page...');
        currentPage++;
        continue;
      }
    }
    
    // Convert to array and limit to requested amount
    const finalResults = Array.from(allResults).slice(0, maxResults);
    
    // Create timestamp for unique filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    
    // Save as JSON
    const jsonFilename = `tunisian_laws_${timestamp}.json`;
    fs.writeFileSync(jsonFilename, JSON.stringify(finalResults, null, 2));
    
    // Save as text file for easy reading
    const txtFilename = `tunisian_laws_${timestamp}.txt`;
    fs.writeFileSync(txtFilename, finalResults.join('\n\n'));
    
    // Create a summary report
    const summaryReport = {
      totalCollected: finalResults.length,
      pagesProcessed: currentPage - 1,
      timestamp: new Date().toISOString(),
      sampleLaws: finalResults.slice(0, 10),
      languageBreakdown: {
        arabic: finalResults.filter(law => /[\u0600-\u06FF]/.test(law)).length,
        french: finalResults.filter(law => law.includes('Loi') || law.includes('Décret')).length
      }
    };
    
    const summaryFilename = `scraping_summary_${timestamp}.json`;
    fs.writeFileSync(summaryFilename, JSON.stringify(summaryReport, null, 2));
    
    console.log('\n=== SCRAPING COMPLETE ===');
    console.log(` Successfully collected ${finalResults.length} unique Tunisian laws`);
    console.log(` Processed ${currentPage - 1} pages`);
    console.log(` Language breakdown:`);
    console.log(`   - Arabic laws: ${summaryReport.languageBreakdown.arabic}`);
    console.log(`   - French laws: ${summaryReport.languageBreakdown.french}`);
    console.log(`\n📁 Files created:`);
    console.log(`   - ${jsonFilename} (JSON format)`);
    console.log(`   - ${txtFilename} (Text format)`);
    console.log(`   - ${summaryFilename} (Summary report)`);
    
    await browser.close();
    console.log('\n Browser closed successfully');
    
  } catch (error) {
    console.error(' Fatal error occurred:', error);
    process.exit(1);
  }
})();