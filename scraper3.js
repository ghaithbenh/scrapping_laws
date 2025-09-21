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
    
    // Set timeouts and user agent
    page.setDefaultNavigationTimeout(60000);
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    
    const allResults = new Set(); // Use Set to avoid duplicates
    let currentPage = 1;
    let totalProcessed = 0;
    const resultsPerPage = 10; // Organic laws typically have fewer results per page
    const maxResults = 2000;
    
    console.log('Starting to scrape Organic Laws...');
    
    while (allResults.size < maxResults && currentPage <= 200) { // Safety limit
      const startRecord = ((currentPage - 1) * resultsPerPage) + 1;
      const url = `https://www.pist.tn/search?cc=Loi+Organique&ln=en&jrec=${startRecord}`;
      
      console.log(`\n--- Page ${currentPage} (Starting from record ${startRecord}) ---`);
      console.log(`URL: ${url}`);
      
      try {
        await page.goto(url, { 
          waitUntil: 'networkidle2',
          timeout: 60000 
        });
        
        // Wait for content to load
        await new Promise(resolve => setTimeout(resolve, 3000));
        
        // Check if the target selector exists
        const hasContent = await page.$('.latestadditionsbox');
        if (!hasContent) {
          console.log('No .latestadditionsbox found, trying alternative selectors...');
          
          // Try alternative approaches to extract data
          const pageResults = await page.evaluate(() => {
            const results = [];
            
            // Try multiple selectors for organic law content
            const selectors = [
              '.latestadditionsbox tr',
              '.searchresults tr',
              'table tr',
              '.record',
              'strong',
              'a[href*="record"]'
            ];
            
            selectors.forEach(selector => {
              const elements = document.querySelectorAll(selector);
              elements.forEach(element => {
                let text = '';
                if (selector.includes('tr')) {
                  text = element.innerText ? element.innerText.trim() : '';
                } else {
                  text = element.textContent ? element.textContent.trim() : '';
                }
                
                // Filter meaningful organic law content
                if (text.length > 15 && 
                    (text.includes('Organique') || 
                     text.includes('Loi Organique') || 
                     text.includes('قانون أساسي') ||
                     text.includes('أساسي') ||
                     text.includes('organic') ||
                     (text.includes('Loi') && text.includes('n°')) ||
                     (text.includes('قانون') && text.includes('عدد')) ||
                     text.match(/\d{4}/) && text.length > 30)) { // Has year and substantial content
                  results.push(text);
                }
              });
            });
            
            return [...new Set(results)]; // Remove duplicates
          });
          
          console.log(`Found ${pageResults.length} organic law entries using alternative methods`);
          pageResults.forEach(result => allResults.add(result));
          
        } else {
          // Original approach if .latestadditionsbox exists
          console.log('Found .latestadditionsbox, extracting table rows...');
          
          const newRows = await page.$$eval('.latestadditionsbox tr', rows =>
            rows.map(r => r.innerText.trim()).filter(text => 
              text.length > 10 && 
              !text.includes('External link') && 
              text !== '' &&
              !text.match(/^\s*$/)
            )
          );
          
          console.log(`Found ${newRows.length} table rows on this page`);
          
          // Add each row to our collection (avoiding duplicates with Set)
          for (const row of newRows) {
            if (allResults.size >= maxResults) break;
            allResults.add(row);
          }
        }
        
        totalProcessed = allResults.size;
        console.log(`Total unique organic laws collected: ${allResults.size}`);
        
        // Show sample of what we found
        if (allResults.size > 0) {
          const sampleArray = Array.from(allResults);
          console.log('Latest samples:');
          sampleArray.slice(-3).forEach((item, i) => {
            console.log(`  ${i + 1}: ${item.substring(0, 150)}...`);
          });
        }
        
        // Check if we've reached our target
        if (allResults.size >= maxResults) {
          console.log(`Reached target of ${maxResults} organic laws!`);
          break;
        }
        
        // Try to find next page button
        const nextBtn = await page.$('a[title="Next page"], .next, .paginate_button.next, a[href*="jrec="]');
        
        if (nextBtn) {
          console.log('Found next button, navigating...');
          try {
            await Promise.all([
              page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }),
              nextBtn.click()
            ]);
          } catch (navError) {
            console.log('Navigation via button failed, trying URL approach...');
            currentPage++;
            continue;
          }
        } else {
          console.log('No next button found, trying scroll and next page via URL...');
          
          // Try scrolling first (as in original code)
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
          await new Promise(resolve => setTimeout(resolve, 2000)); // Fixed waitForTimeout
          
          // Check if scrolling loaded new content
          const afterScrollResults = await page.$$eval('.latestadditionsbox tr', rows =>
            rows.map(r => r.innerText.trim()).filter(text => text.length > 10)
          ).catch(() => []);
          
          if (afterScrollResults.length === 0) {
            console.log('No new content after scroll, trying next page...');
            currentPage++;
            
            // If no results found for several pages, we might be at the end
            const previousSize = allResults.size;
            if (allResults.size === previousSize && currentPage > 5) {
              console.log('No new results found, likely reached end of data.');
              break;
            }
            continue;
          }
        }
        
        currentPage++;
        
        // Respectful delay between requests
        await new Promise(resolve => setTimeout(resolve, 350));
        
      } catch (error) {
        console.error(`Error on page ${currentPage}:`, error.message);
        
        // Try direct URL navigation for next page
        console.log('Trying to continue with next page...');
        currentPage++;
        
        // Don't give up immediately, try a few more pages
        if (currentPage <= 10) {
          continue;
        } else {
          console.log('Too many errors, stopping scrape.');
          break;
        }
      }
    }
    
    // Convert to array and prepare final results
    const finalResults = Array.from(allResults).slice(0, maxResults);
    
    // Create timestamp for unique filenames
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    
    // Save as JSON (original format requested)
    const jsonFilename = `loi_organique_trs_${timestamp}.json`;
    fs.writeFileSync(jsonFilename, JSON.stringify(finalResults, null, 2));
    
    // Save as text file for easy reading
    const txtFilename = `loi_organique_${timestamp}.txt`;
    fs.writeFileSync(txtFilename, finalResults.join('\n\n' + '='.repeat(50) + '\n\n'));
    
    // Create detailed summary report
    const summaryReport = {
      totalCollected: finalResults.length,
      pagesProcessed: currentPage - 1,
      timestamp: new Date().toISOString(),
      searchUrl: 'https://www.pist.tn/search?cc=Loi+Organique&ln=en',
      sampleLaws: finalResults.slice(0, 5),
      statistics: {
        averageLength: Math.round(finalResults.reduce((sum, law) => sum + law.length, 0) / finalResults.length),
        languageBreakdown: {
          arabic: finalResults.filter(law => /[\u0600-\u06FF]/.test(law)).length,
          french: finalResults.filter(law => law.includes('Organique') || law.includes('Loi')).length,
          english: finalResults.filter(law => /organic|law/i.test(law) && !/[\u0600-\u06FF]/.test(law)).length
        }
      }
    };
    
    const summaryFilename = `organic_scraping_summary_${timestamp}.json`;
    fs.writeFileSync(summaryFilename, JSON.stringify(summaryReport, null, 2));
    
    console.log('\n' + '='.repeat(20));
    console.log('⚖️  ORGANIC LAW SCRAPING COMPLETE');
    console.log('='.repeat(20));
    console.log(`✅ Successfully collected ${finalResults.length} unique organic law entries`);
    console.log(`📄 Processed ${currentPage - 1} pages`);
    console.log(`📊 Content statistics:`);
    console.log(`   - Average entry length: ${summaryReport.statistics.averageLength} characters`);
    console.log(`   - Arabic entries: ${summaryReport.statistics.languageBreakdown.arabic}`);
    console.log(`   - French entries: ${summaryReport.statistics.languageBreakdown.french}`);
    console.log(`   - English entries: ${summaryReport.statistics.languageBreakdown.english}`);
    console.log(`\n📁 Files created:`);
    console.log(`   - ${jsonFilename} (JSON format - your original request)`);
    console.log(`   - ${txtFilename} (Text format for reading)`);
    console.log(`   - ${summaryFilename} (Detailed summary report)`);
    
    await browser.close();
    console.log('\n🎉 Browser closed successfully');
    
  } catch (error) {
    console.error('❌ Fatal error occurred:', error);
    console.error('Stack trace:', error.stack);
    process.exit(1);
  }
})();