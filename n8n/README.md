# SiteDesk  /  Automation atlas

19 workflows · 14 active at capture · 5 inactive

These are screenshots of reconstructed workflow diagrams using the n8n node labels, positions and connections in [maps.json](maps.json). Open an image at full size to trace branches. The diagrams omit private parameters, workflow IDs, credentials and execution data. Each edge stores the source and destination node indexes followed by its connection type.

For a hands-on example, import [demo.json](demo.json) into n8n and choose **Execute workflow**. The manual example processes one fictional enquiry locally and produces a proposed action. It has no messaging credentials or external calls. The maps are reference data, not executable workflows.

## 1. 02 | WhatsApp Inbound AI Agent  ·  Active

Receives WhatsApp callbacks, checks signatures and separates delivery events from conversations. Human takeover suppresses AI replies.

![02 | WhatsApp Inbound AI Agent](../docs/flow1.png)

## 2. SiteDesk | WhatsApp replies  ·  Active

Claims pending replies each minute, hands them to the sender and records the outcome. Check the queue before retrying a failed send.

![SiteDesk | WhatsApp replies](../docs/flow2.png)

## 3. Util | Notify Sales Team  ·  Active

Routes alerts to the sales team when a conversation needs attention. Check the assigned recipient and escalation record together.

![Util | Notify Sales Team](../docs/flow3.png)

## 4. SiteDesk | Twilio delivery check  ·  Inactive

Checks provider delivery state for previously submitted messages. This separate polling workflow was inactive at capture.

![SiteDesk | Twilio delivery check](../docs/flow4.png)

## 5. 10 | Property Announcement (Dry-run Draft)  ·  Inactive

Previews a property announcement without sending a campaign. Review recipient eligibility before enabling any delivery.

![10 | Property Announcement (Dry-run Draft)](../docs/flow5.png)

## 6. 09 | Daily Staff Summary Email  ·  Active

Compiles staff activity into daily summaries. Compare email results with the Emails page.

![09 | Daily Staff Summary Email](../docs/flow6.png)

## 7. 07 | Media Archiver  ·  Active

Archives incoming media and associates the saved object with the conversation. Check the storage record before retrying.

![07 | Media Archiver](../docs/flow7.png)

## 8. Util | Generate Brochure PDFs  ·  Inactive

Builds brochure PDFs for property collateral. Review generated pages before sharing them.

![Util | Generate Brochure PDFs](../docs/flow8.png)

## 9. Util | Sync Knowledge Base (embeddings)  ·  Inactive

Prepares knowledge base embeddings so property information can be retrieved during conversations.

![Util | Sync Knowledge Base (embeddings)](../docs/flow9.png)

## 10. Util | Send WhatsApp  ·  Active

Checks messaging eligibility, submits a WhatsApp message and distinguishes blocked, failed and submitted results. Submission alone does not prove delivery.

![Util | Send WhatsApp](../docs/flow10.png)

## 11. 08 | Booking Calendar Page (own calendar)  ·  Active

Displays the customer calendar and handles slot selection. Confirm that a visit exists before retrying a booking.

![08 | Booking Calendar Page (own calendar)](../docs/flow11.png)

## 12. 07 | Agent Actions (pickers, photos, booking)  ·  Active

Provides the agent with project choices, photos and booking actions. Verify project and buyer before confirming.

![07 | Agent Actions (pickers, photos, booking)](../docs/flow12.png)

## 13. Util | Setup (KB embeddings + Twilio templates)  ·  Inactive

Initializes knowledge and message template references. Review existing resources before rerunning setup.

![Util | Setup (KB embeddings + Twilio templates)](../docs/flow13.png)

## 14. Error Handler  ·  Active

Collects failure details and raises operational alerts. Match the failed execution to the affected record before replaying.

![Error Handler](../docs/flow14.png)

## 15. 01 | Lead Capture (All Sources)  ·  Active

Normalizes website, Facebook and portal email enquiries. Separates rejected records and repeat sources from new leads.

![01 | Lead Capture (All Sources)](../docs/flow15.png)

## 16. 06 | Visit Calendar Sync (Google Calendar)  ·  Active

Reflects visit changes in Google Calendar. Check the event identifier when investigating duplicate calendar entries.

![06 | Visit Calendar Sync (Google Calendar)](../docs/flow16.png)

## 17. 05 | Daily Owner Digest  ·  Active

Compiles the owner’s daily activity digest. Compare totals against the same reporting date in Analytics.

![05 | Daily Owner Digest](../docs/flow17.png)

## 18. 04 | Follow-up Drip  ·  Active

Selects leads due for follow-up and routes eligible sends. Check consent and recent conversation history before retrying.

![04 | Follow-up Drip](../docs/flow18.png)

## 19. 03 | Site Visit Reminders  ·  Active

Selects upcoming appointments for reminders. Review the visit time and reminder log to avoid duplicate notifications.

![03 | Site Visit Reminders](../docs/flow19.png)
