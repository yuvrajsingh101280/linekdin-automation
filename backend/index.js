import { chromium } from 'playwright';
import dotenv from 'dotenv';
import cron from 'node-cron';
import fs from 'fs';

dotenv.config();

const EMAIL = process.env.LINKEDIN_EMAIL;
const PASSWORD = process.env.LINKEDIN_PASSWORD;
const WELCOME_MESSAGE = process.env.WELCOME_MESSAGE;

const messagedFilePath = './messagedUsers.json';
let messagedUsers = [];

// Load or create messagedUsers.json
if (fs.existsSync(messagedFilePath)) {
    messagedUsers = JSON.parse(fs.readFileSync(messagedFilePath, 'utf-8'));
} else {
    fs.writeFileSync(messagedFilePath, JSON.stringify([]));
}

async function autoAcceptAndMessage() {
    const browser = await chromium.launch({ headless: false }); // true for production
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
        // 1. Login
        await page.goto('https://www.linkedin.com/login', { waitUntil: 'domcontentloaded' });
        await page.fill('input#username', EMAIL);
        await page.fill('input#password', PASSWORD);
        await page.click('button[type="submit"]');
        await page.waitForTimeout(3000);

        // 2. Accept connection requests
        await page.goto('https://www.linkedin.com/mynetwork/invitation-manager/', { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(5000);

        const acceptButtons = await page.$$('button:has-text("Accept")');
        console.log(`Found ${acceptButtons.length} connection requests.`);

        for (let btn of acceptButtons) {
            await btn.click();
            await page.waitForTimeout(1000);
        }

        // 3. Go to connections page
        await page.goto('https://www.linkedin.com/mynetwork/invite-connect/connections/', { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(5000);

        const connectionLinks = await page.$$('a[data-control-name="connection_profile"]');

        for (let link of connectionLinks) {
            const href = await link.getAttribute('href');
            if (!href) continue;

            const profileUrl = `https://www.linkedin.com${href}`;

            if (messagedUsers.includes(profileUrl)) {
                console.log(`Already messaged: ${profileUrl}`);
                continue;
            }

            await page.goto(profileUrl, { waitUntil: 'domcontentloaded' });
            await page.waitForTimeout(3000);

            const messageButton = await page.$('button:has-text("Message")');
            if (messageButton) {
                await messageButton.click();
                await page.waitForSelector('div.msg-form__contenteditable', { timeout: 5000 });

                const messageBox = await page.$('div.msg-form__contenteditable');
                if (messageBox) {
                    await messageBox.click();
                    await messageBox.type(WELCOME_MESSAGE, { delay: 50 });
                    await page.keyboard.press('Enter');

                    console.log(`Message sent to ${profileUrl}`);

                    messagedUsers.push(profileUrl);
                    fs.writeFileSync(messagedFilePath, JSON.stringify(messagedUsers, null, 2));
                } else {
                    console.log(`Could not find message box for ${profileUrl}`);
                }
            } else {
                console.log(`No Message button found for ${profileUrl}`);
            }

            await page.waitForTimeout(2000);
        }

    } catch (err) {
        console.error('Error during automation:', err);
    } finally {
        await browser.close();
    }
}

// Run immediately
autoAcceptAndMessage();

// Run every 5 minutes
cron.schedule('*/5 * * * *', () => {
    console.log('Running LinkedIn automation task...');
    autoAcceptAndMessage();
});
