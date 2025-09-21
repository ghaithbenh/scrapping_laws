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
    page.setDefaultNavigationTimeout(60000);
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    
    const allResults = new Set(); // Use Set to avoid duplicates
    let currentPage = 1;
    const maxPages = 20;
    const targetResults = 2000;
    const resultsPerPage = 10; // Typical for decree pages
    
    console.log(`Starting to scrape Decrees - Target: ${targetResults} results from ${maxPages} pages`);
    
    while (allResults.size < targetResults && currentPage <= maxPages) {
      const startRecord = ((currentPage - 1) * resultsPerPage) + 1;
      const url = `https://www.pist.tn/search?cc=Decrét&ln=en&jrec=${startRecord}`;
      
      console.log(`\n--- Page ${currentPage}/${maxPages} (Records starting from ${startRecord}) ---`);
      console.log(`URL: ${url}`);
      
      try {
        await page.goto(url, { 
          waitUntil: 'networkidle2',
          timeout: 60000 
        });
        
        // Wait for content to load
        await new Promise(resolve => setTimeout(resolve, 3000));
        
        // Extract table rows using multiple approaches
        const pageResults = await page.evaluate(() => {
          const results = [];
          
          // Method 1: Look for .latestadditionsbox tr elements
          const latestBoxRows = document.querySelectorAll('.latestadditionsbox tr');
          latestBoxRows.forEach(tr => {
            const text = tr.innerText.trim();
            if (text.length > 10) {
              results.push({
                content: text,
                source: 'latestadditionsbox'
              });
            }
          });
          
          // Method 2: Look for any table rows with decree content
          if (results.length === 0) {
            const allRows = document.querySelectorAll('tr');
            allRows.forEach(tr => {
              const text = tr.innerText.trim();
              // Filter for decree-related content
              if (text.length > 15 && 
                  (text.includes('Décret') || 
                   text.includes('مرسوم') || // Arabic for decree
                   text.includes('Decree') ||
                   text.match(/n°\s*\d+/) || // French decree number pattern
                   text.match(/عدد\s*\d+/) || // Arabic decree number pattern
                   (text.includes('du') && text.match(/\d{4}/)) || // French date pattern
                   (text.includes('لسنة') && text.match(/\d{4}/)))) { // Arabic year pattern
                results.push({
                  content: text,
                  source: 'general_tr'
                });
              }
            });
          }
          
          // Method 3: Look for strong elements with decree titles
          if (results.length === 0) {
            const strongElements = document.querySelectorAll('strong');
            strongElements.forEach(strong => {
              const text = strong.innerText.trim();
              if (text.length > 20 && 
                  (text.includes('Décret') || text.includes('مرسوم'))) {
                results.push({
                  content: text,
                  source: 'strong_elements'
                });
              }
            });
          }
          
          // Remove duplicates and return unique results
          const uniqueResults = [];
          const seen = new Set();
          
          results.forEach(item => {
            if (!seen.has(item.content)) {
              seen.add(item.content);
              uniqueResults.push(item);
            }
          });
          
          return uniqueResults;
        });
        
        console.log(`Found ${pageResults.length} decree entries on this page`);
        
        if (pageResults.length > 0) {
          // Show source breakdown
          const sources = {};
          pageResults.forEach(item => {
            sources[item.source] = (sources[item.source] || 0) + 1;
          });
          console.log('Sources:', sources);
          
          // Add to our collection
          pageResults.forEach(result => {
            allResults.add(result.content);
          });
          
          // Show sample
          console.log('Sample from this page:');
          pageResults.slice(0, 2).forEach((item, i) => {
            console.log(`  ${i + 1}: ${item.content.substring(0, 100)}...`);
          });
        } else {
          console.log('No decree content found on this page');
        }
        
        console.log(`Total unique decrees collected: ${allResults.size}/${targetResults}`);
        
        // Check if we've reached our target
        if (allResults.size >= targetResults) {
          console.log(`Reached target of ${targetResults} decrees!`);
          break;
        }
        
        currentPage++;
        
        // Respectful delay between requests
        await new Promise(resolve => setTimeout(resolve, 2000));
        
      } catch (error) {
        console.error(`Error on page ${currentPage}:`, error.message);
        console.log('Trying to continue with next page...');
        currentPage++;
        continue;
      }
    }
    
    // Convert to array and prepare final results
    const finalResults = Array.from(allResults).slice(0, targetResults);
    
    // Create timestamp for unique filenames
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    
    // Save as JSON with simple array format
    const jsonFilename = `decree_trs_${timestamp}.json`;
    fs.writeFileSync(jsonFilename, JSON.stringify(finalResults, null, 2));
    
    // Save as text file
    const txtFilename = `decree_trs_${timestamp}.txt`;
    const textContent = finalResults.map((content, i) => 
      `=== DECREE ${i + 1} ===\n${content}`
    ).join('\n\n');
    fs.writeFileSync(txtFilename, textContent);
    
    // Create summary report
    const summaryReport = {
      totalCollected: finalResults.length,
      targetAmount: targetResults,
      pagesProcessed: currentPage - 1,
      maxPagesPlanned: maxPages,
      timestamp: new Date().toISOString(),
      searchUrl: 'https://www.pist.tn/search?cc=Decrét&ln=en',
      sampleDecrees: finalResults.slice(0, 5),
      statistics: {
        averageLength: Math.round(finalResults.reduce((sum, decree) => sum + decree.length, 0) / finalResults.length),
        languageBreakdown: {
          arabic: finalResults.filter(decree => /[\u0600-\u06FF]/.test(decree)).length,
          french: finalResults.filter(decree => decree.includes('Décret')).length,
          withNumbers: finalResults.filter(decree => /n°\s*\d+|عدد\s*\d+/.test(decree)).length
        }
      }
    };
    
    const summaryFilename = `decree_scraping_summary_${timestamp}.json`;
    fs.writeFileSync(summaryFilename, JSON.stringify(summaryReport, null, 2));
    
    console.log('\n' + '='.repeat(60));
    console.log('📜 DECREE SCRAPING COMPLETE');
    console.log('='.repeat(60));
    console.log(`✅ Successfully collected ${finalResults.length} unique decree entries`);
    console.log(`📄 Processed ${currentPage - 1} pages out of ${maxPages} planned`);
    console.log(`🎯 Target: ${targetResults} | Achieved: ${finalResults.length} (${Math.round(finalResults.length/targetResults*100)}%)`);
    console.log(`📊 Content statistics:`);
    console.log(`   - Average entry length: ${summaryReport.statistics.averageLength} characters`);
    console.log(`   - Arabic decrees: ${summaryReport.statistics.languageBreakdown.arabic}`);
    console.log(`   - French decrees: ${summaryReport.statistics.languageBreakdown.french}`);
    console.log(`   - Decrees with numbers: ${summaryReport.statistics.languageBreakdown.withNumbers}`);
    console.log(`\n📁 Files created:`);
    console.log(`   - ${jsonFilename} (JSON array format)`);
    console.log(`   - ${txtFilename} (Text format for reading)`);
    console.log(`   - ${summaryFilename} (Detailed summary report)`);
    
    await browser.close();
    console.log('\nBrowser closed successfully');
    
  } catch (error) {
    console.error('Fatal error occurred:', error);
    console.error('Stack trace:', error.stack);
    process.exit(1);
  }
})();