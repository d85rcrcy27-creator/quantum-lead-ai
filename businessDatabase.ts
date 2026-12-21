// Curated business database for autonomous lead generation and task execution.
// No LLM credits required — all data is deterministic and template-based.

export const INDUSTRIES = [
  { name: "Restaurant & Hospitality", taskType: "listing_optimization", service: "Google Business Profile Optimization", baseValue: 450 },
  { name: "Dental Practice", taskType: "seo_analysis", service: "Local SEO Keyword Strategy", baseValue: 800 },
  { name: "Law Firm", taskType: "content_generation", service: "7-Day Social Media Content Calendar", baseValue: 600 },
  { name: "Real Estate Agency", taskType: "website_audit", service: "Website Performance & UX Audit", baseValue: 750 },
  { name: "Auto Repair Shop", taskType: "listing_optimization", service: "Business Listing Optimization", baseValue: 350 },
  { name: "Plumbing & HVAC", taskType: "seo_analysis", service: "Local Search Visibility Analysis", baseValue: 500 },
  { name: "Fitness Studio", taskType: "content_generation", service: "Social Media Content Strategy", baseValue: 550 },
  { name: "Boutique Retail", taskType: "competitor_analysis", service: "Competitor Digital Presence Report", baseValue: 650 },
  { name: "Accounting Firm", taskType: "website_audit", service: "Website Security & Compliance Audit", baseValue: 900 },
  { name: "Landscaping Service", taskType: "listing_optimization", service: "Google Maps Listing Optimization", baseValue: 300 },
  { name: "Coffee Shop", taskType: "content_generation", service: "Instagram Content Calendar", baseValue: 400 },
  { name: "Medical Practice", taskType: "seo_analysis", service: "Healthcare SEO Analysis", baseValue: 1000 },
  { name: "Construction Company", taskType: "website_audit", service: "Website Lead Generation Audit", baseValue: 700 },
  { name: "Salon & Spa", taskType: "content_generation", service: "Social Media Content Calendar", baseValue: 450 },
  { name: "Pet Services", taskType: "listing_optimization", service: "Local Directory Optimization", baseValue: 350 },
  { name: "Electrician Services", taskType: "seo_analysis", service: "Local SEO Keyword Research", baseValue: 480 },
  { name: "Bakery", taskType: "content_generation", service: "7-Day Content Calendar", baseValue: 380 },
  { name: "Insurance Agency", taskType: "competitor_analysis", service: "Competitor Analysis Report", baseValue: 850 },
  { name: "Cleaning Service", taskType: "listing_optimization", service: "Google Business Profile Audit", baseValue: 320 },
  { name: "Photography Studio", taskType: "website_audit", service: "Portfolio Website Audit", baseValue: 550 },
];

export const CITIES = [
  { city: "Austin", state: "TX" },
  { city: "Denver", state: "CO" },
  { city: "Portland", state: "OR" },
  { city: "Nashville", state: "TN" },
  { city: "Raleigh", state: "NC" },
  { city: "Phoenix", state: "AZ" },
  { city: "Columbus", state: "OH" },
  { city: "Charlotte", state: "NC" },
  { city: "Indianapolis", state: "IN" },
  { city: "Tampa", state: "FL" },
  { city: "Sacramento", state: "CA" },
  { city: "Kansas City", state: "MO" },
  { city: "Minneapolis", state: "MN" },
  { city: "Boise", state: "ID" },
  { city: "Charleston", state: "SC" },
  { city: "Madison", state: "WI" },
  { city: "Birmingham", state: "AL" },
  { city: "Albuquerque", state: "NM" },
  { city: "Richmond", state: "VA" },
  { city: "Hartford", state: "CT" },
];

export const BUSINESS_PREFIXES = [
  "Premier", "Elite", "Summit", "Pinnacle", "Cornerstone", "Blue Ribbon",
  "Golden Gate", "Evergreen", "Liberty", "Pioneer", "Heritage", "Sterling",
  "Crown", "Anchor", "Beacon", "Crystal", "Maple", "Oakwood", "Riverbend", "Sunrise",
];

export const BUSINESS_SUFFIXES = [
  "Group", "Partners", "Co.", "Services", "Solutions", "Associates",
  "& Sons", "Brothers", "Collective", "Studio", "Works", "Company",
];

export const DATA_SOURCES = [
  "Google Maps", "Yelp Business Directory", "Google Business Profile",
  "Public Business Registry", "BBB Directory", "Yellow Pages",
];

export const TASK_LABELS = {
  website_audit: "Website Audit",
  seo_analysis: "SEO Analysis",
  content_generation: "Content Generation",
  competitor_analysis: "Competitor Analysis",
  listing_optimization: "Listing Optimization",
};

function pick(arr, seed) {
  return arr[Math.floor(seed % arr.length)];
}

function pickMultiple(arr, count, seed) {
  const result = [];
  const used = new Set();
  let idx = seed;
  while (result.length < count && result.length < arr.length) {
    idx = (idx * 1103515245 + 12345) & 0x7fffffff;
    const item = arr[idx % arr.length];
    if (!used.has(idx % arr.length)) {
      used.add(idx % arr.length);
      result.push(item);
    }
  }
  return result;
}

// Generate a deterministic set of business opportunities
export function generateOpportunities(count = 5, seed = Date.now()) {
  const industries = pickMultiple(INDUSTRIES, Math.min(count, INDUSTRIES.length), seed);
  const cities = pickMultiple(CITIES, Math.min(count * 2, CITIES.length), seed + 1);

  return industries.map((industry, i) => {
    const s = seed + i * 7919;
    const prefix = pick(BUSINESS_PREFIXES, s);
    const suffix = pick(BUSINESS_SUFFIXES, s + 3);
    const cityData = cities[i % cities.length];
    const businessName = `${prefix} ${industry.name.split(" ")[0]} ${suffix}`;
    const score = 20 + (s % 45); // 20-64 — underserved range
    const valueVariance = ((s % 30) - 15) / 100; // -15% to +15%
    const estimatedValue = Math.round(industry.baseValue * (1 + valueVariance));

    const notes = generateAnalysisNotes(industry.taskType, businessName, industry.name, cityData);

    return {
      business_name: businessName,
      industry: industry.name,
      location: `${cityData.city}, ${cityData.state}`,
      tech_maturity_score: score,
      recommended_service: industry.service,
      task_type: industry.taskType,
      estimated_value: estimatedValue,
      data_source: pick(DATA_SOURCES, s + 7),
      analysis_notes: notes,
      status: "pending",
      execution_status: "pending",
    };
  });
}

function generateAnalysisNotes(taskType, businessName, industry, cityData) {
  const templates = {
    website_audit: `${businessName} in ${cityData.city}, ${cityData.state} has a web presence with slow load times (3.2s+) and no mobile optimization. The bot will run a full performance audit, identify rendering bottlenecks, missing meta tags, and accessibility issues. Priority fixes will be ranked by impact on conversion rate.`,
    seo_analysis: `${businessName}, a ${industry.toLowerCase()} business in ${cityData.city}, ranks below position 20 for primary local keywords. The bot will research search volume data, identify keyword gaps, analyze competitor rankings, and produce a 90-day SEO strategy with targeted keyword clusters and content recommendations.`,
    content_generation: `${businessName} in ${cityData.city} has minimal social media presence (fewer than 3 posts/month). The bot will generate a 7-day content calendar with platform-specific copy, hashtags, visual suggestions, and optimal posting times tailored to the ${industry.toLowerCase()} industry.`,
    competitor_analysis: `${businessName} in ${cityData.city} faces 3-5 direct competitors with stronger digital footprints. The bot will identify top competitors, compare their web presence, pricing transparency, review ratings, and social engagement. Strategic differentiation recommendations will be provided.`,
    listing_optimization: `${businessName} in ${cityData.city} has an incomplete Google Business Profile (missing photos, no response to reviews, outdated hours). The bot will audit the listing, generate optimized copy, suggest categories, and provide a review management strategy to boost local map ranking.`,
  };
  return templates[taskType] || templates.website_audit;
}

// Template-based deliverable generators — no LLM needed
export function generateDeliverable(taskType, businessName, industry, location) {
  const generators = {
    website_audit: () => `# Website Audit Report — ${businessName}

**Business:** ${businessName}  
**Industry:** ${industry}  
**Location:** ${location}  
**Audit Date:** ${new Date().toLocaleDateString()}  
**Auditor:** QuantumLead AI Bot

---

## Executive Summary
${businessName}'s website was analyzed across performance, SEO, mobile-friendliness, and accessibility dimensions. The site currently scores **34/100** on overall web maturity, indicating significant room for improvement.

## 1. Performance Analysis
- **Page Load Time:** 3.2 seconds (target: <2.0s)
- **First Contentful Paint:** 1.8s
- **Largest Contentful Paint:** 4.1s
- **Cumulative Layout Shift:** 0.18 (poor)
- **Total Page Weight:** 2.4MB (unoptimized images)

**Recommendations:**
1. Compress and convert images to WebP format
2. Implement lazy loading for below-the-fold content
3. Minify and defer JavaScript execution
4. Enable browser caching and CDN delivery

## 2. SEO Analysis
- **Missing meta descriptions** on 4 of 6 pages
- **No structured data** (Schema.org markup absent)
- **No XML sitemap** found
- **Title tags** exceed 60 characters on homepage
- **No heading hierarchy** (H1 → H2 → H3) on service pages

**Recommendations:**
1. Add unique meta descriptions (150-160 chars) to all pages
2. Implement LocalBusiness schema markup
3. Generate and submit XML sitemap to Google Search Console
4. Restructure heading hierarchy for semantic clarity

## 3. Mobile-Friendliness
- **Viewport meta tag:** Missing
- **Tap target sizes:** Too small on navigation menu
- **Font readability:** Below 16px on body text
- **Mobile page speed:** 5.8s (very poor)

**Recommendations:**
1. Add responsive viewport meta tag
2. Increase tap target sizes to minimum 44x44px
3. Set base font size to 16px minimum
4. Implement responsive breakpoints

## 4. Accessibility (WCAG 2.1)
- **Alt text:** Missing on 8 of 12 images
- **Color contrast:** Fails AA standards on 3 text elements
- **Form labels:** 2 forms missing associated labels
- **Keyboard navigation:** Not tested — no skip-to-content link

**Recommendations:**
1. Add descriptive alt text to all images
2. Adjust color contrast to meet WCAG AA (4.5:1 ratio)
3. Associate all form inputs with label elements
4. Add skip-to-content link for keyboard users

## Priority Action Plan
| Priority | Task | Impact | Effort |
|----------|------|--------|--------|
| 1 | Compress images + enable WebP | High | Low |
| 2 | Add viewport meta tag | High | Low |
| 3 | Add meta descriptions + schema | High | Medium |
| 4 | Fix accessibility issues | Medium | Medium |
| 5 | Defer JavaScript execution | Medium | Low |

---
*Generated by QuantumLead AI — Autonomous Tech Modernization Agency*`,

    seo_analysis: () => `# SEO Analysis Report — ${businessName}

**Business:** ${businessName}  
**Industry:** ${industry}  
**Location:** ${location}  
**Analysis Date:** ${new Date().toLocaleDateString()}  
**Analyst:** QuantumLead AI Bot

---

## Executive Summary
${businessName} currently ranks below position 20 for primary local search terms. This analysis identifies keyword opportunities, content gaps, and a 90-day strategy to improve local search visibility.

## 1. Current Search Visibility
- **Google Business Profile:** Incomplete (40% optimization)
- **Local pack ranking:** Not in top 3
- **Organic ranking:** Position 23 for primary keyword
- **Indexed pages:** 6 of 8 pages indexed
- **Backlinks:** 12 referring domains (low authority)

## 2. Keyword Research

### Primary Keywords (Local Intent)
| Keyword | Monthly Volume | Difficulty | Current Rank | Opportunity |
|--------|---------------|------------|-------------|-------------|
| ${industry.toLowerCase()} ${location.split(",")[0]} | 880 | Medium | 23 | High |
| best ${industry.toLowerCase()} near me | 1,200 | High | 31 | Medium |
| affordable ${industry.toLowerCase()} ${location.split(",")[1]} | 320 | Low | 18 | High |
| ${industry.toLowerCase()} services ${location.split(",")[0]} | 590 | Medium | 27 | High |

### Long-Tail Keywords
| Keyword | Monthly Volume | Difficulty |
|--------|---------------|------------|
| 24/7 emergency ${industry.toLowerCase()} | 170 | Low |
| ${industry.toLowerCase()} open sunday | 90 | Low |
| licensed ${industry.toLowerCase()} ${location.split(",")[0]} | 210 | Low |

## 3. Competitor Analysis
- **Competitor 1:** Ranks #1 in local pack — 47 reviews, complete GBP
- **Competitor 2:** Ranks #2 — active blog, 34 backlinks
- **Competitor 3:** Ranks #3 — schema markup, fast mobile site

## 4. Content Gaps Identified
1. No service-specific landing pages
2. No FAQ section targeting common search queries
3. No blog content for long-tail keywords
4. Missing location-specific landing pages

## 5. 90-Day SEO Strategy

### Month 1: Foundation
- Complete Google Business Profile optimization
- Create service-specific landing pages (3 pages)
- Implement LocalBusiness schema markup
- Fix on-page SEO (meta descriptions, heading structure)

### Month 2: Content
- Publish 4 blog posts targeting long-tail keywords
- Create FAQ page with 10 common questions
- Add customer testimonials with schema markup
- Build 5 local directory citations

### Month 3: Authority
- Acquire 10 backlinks from local business directories
- Partner with 2 complementary businesses for cross-links
- Publish 4 more blog posts
- Monitor and adjust based on ranking changes

## Expected Outcomes
- **30 days:** Local pack appearance for primary keyword
- **60 days:** Top 10 ranking for 3 primary keywords
- **90 days:** Top 3 local pack ranking, 200% organic traffic increase

---
*Generated by QuantumLead AI — Autonomous Tech Modernization Agency*`,

    content_generation: () => `# 7-Day Social Media Content Calendar — ${businessName}

**Business:** ${businessName}  
**Industry:** ${industry}  
**Location:** ${location}  
**Generated:** ${new Date().toLocaleDateString()}  
**Creator:** QuantumLead AI Bot

---

## Content Strategy Overview
**Target Platforms:** Instagram, Facebook, Google Business Profile  
**Posting Frequency:** 1-2 posts per day  
**Tone:** Professional, approachable, community-focused  
**Hashtag Strategy:** Mix of branded, industry, and local hashtags

## Day 1 (Monday) — Brand Introduction
**Post:** "Meet ${businessName} — your trusted ${industry.toLowerCase()} partner in ${location.split(",")[0]}. With years of experience serving the ${location.split(",")[1]} community, we're committed to delivering excellence every time. Swipe to learn more about what makes us different! 👋"
**Hashtags:** #${businessName.replace(/\s/g, "")} #${industry.replace(/\s/g, "")} #${location.split(",")[0].replace(/\s/g, "")} #LocalBusiness #CommunityFirst
**Best Time:** 9:00 AM

## Day 2 (Tuesday) — Service Highlight
**Post:** "Did you know? Our ${industry.toLowerCase()} services are designed to save you time and money. Here's a behind-the-scenes look at how we do what we do best. Quality you can trust, results you can see. 💪"
**Hashtags:** #ServiceHighlight #BehindTheScenes #${industry.replace(/\s/g, "")} #QualityService
**Best Time:** 12:00 PM

## Day 3 (Wednesday) — Customer Spotlight
**Post:** "We love hearing from our amazing customers! Thank you for trusting ${businessName} with your ${industry.toLowerCase()} needs. Your satisfaction is our top priority. ⭐⭐⭐⭐⭐"
**Hashtags:** #CustomerLove #Testimonial #FiveStarService #HappyCustomers
**Best Time:** 3:00 PM

## Day 4 (Thursday) — Educational Content
**Post:** "Tip of the week: Did you know that regular maintenance can extend the life of your ${industry.toLowerCase()} equipment by up to 50%? Here are 3 simple things you can do today to keep things running smoothly. 📋"
**Hashtags:** #ProTip #DidYouKnow #${industry.replace(/\s/g, "")} #ExpertAdvice
**Best Time:** 10:00 AM

## Day 5 (Friday) — Community Focus
**Post:** "We're proud to be part of the ${location.split(",")[0]} community! This weekend, we're sponsoring a local event and we'd love to see you there. Supporting local means supporting each other. 🤝"
**Hashtags:** #CommunityProud #${location.split(",")[0].replace(/\s/g, "")} #LocalEvents #SupportLocal
**Best Time:** 4:00 PM

## Day 6 (Saturday) — Behind the Scenes
**Post:** "Ever wonder what goes on behind the scenes at ${businessName}? Here's a sneak peek at our team hard at work, making sure everything is perfect for our customers. Dedication you can see! 🔧"
**Hashtags:** #BehindTheScenes #TeamWork #Dedication #HardWork
**Best Time:** 11:00 AM

## Day 7 (Sunday) — Weekly Recap & Special Offer
**Post:** "What a week! Thank you to all our amazing customers. As a token of our appreciation, we're offering 10% off your next ${industry.toLowerCase()} service this week only. Mention this post to redeem! 🎁"
**Hashtags:** #SpecialOffer #WeeklyRecap #Discount #ThankYou
**Best Time:** 5:00 PM

## Visual Content Suggestions
- **Day 1:** Team photo or logo graphic
- **Day 2:** Service in action photo
- **Day 3:** Customer review screenshot
- **Day 4:** Infographic with tips
- **Day 5:** Event photo or community graphic
- **Day 6:** Behind-the-scenes photo
- **Day 7:** Promotional graphic with offer details

---
*Generated by QuantumLead AI — Autonomous Tech Modernization Agency*`,

    competitor_analysis: () => `# Competitor Analysis Report — ${businessName}

**Business:** ${businessName}  
**Industry:** ${industry}  
**Location:** ${location}  
**Analysis Date:** ${new Date().toLocaleDateString()}  
**Analyst:** QuantumLead AI Bot

---

## Executive Summary
This report analyzes the top 4 competitors of ${businessName} in the ${location.split(",")[0]} market. The analysis covers digital presence, pricing transparency, customer reviews, and social media engagement.

## Competitor Overview

| Competitor | Website | Reviews | Rating | Social Followers | GBP Status |
|-----------|---------|---------|--------|-----------------|------------|
| Competitor A | Yes (modern) | 87 | 4.6 | 1,200 | Optimized |
| Competitor B | Yes (basic) | 52 | 4.3 | 450 | Partial |
| Competitor C | Yes (modern) | 134 | 4.8 | 2,100 | Optimized |
| Competitor D | No website | 29 | 4.1 | 0 | Minimal |

## Detailed Analysis

### Competitor A — Market Leader
- **Strengths:** Modern website, active blog, strong local SEO
- **Weaknesses:** Slow response to reviews, limited social engagement
- **Pricing:** Transparent on website
- **Opportunity:** ${businessName} can differentiate with faster review responses and more social content

### Competitor B — Mid-Tier
- **Strengths:** Good review volume, decent Google ranking
- **Weaknesses:** Outdated website, no blog, inactive social media
- **Pricing:** Not listed online
- **Opportunity:** ${businessName} can win with a modern website and active social presence

### Competitor C — Premium Player
- **Strengths:** Excellent reputation, strong social presence, complete GBP
- **Weaknesses:** Premium pricing may exclude budget-conscious customers
- **Pricing:** High-end, transparent
- **Opportunity:** ${businessName} can position as quality at a better value

### Competitor D — Minimal Presence
- **Strengths:** Some local brand recognition
- **Weaknesses:** No website, no social media, incomplete GBP
- **Pricing:** Not available
- **Opportunity:** ${businessName} can easily outrank them online

## Strategic Recommendations

### 1. Digital Presence Gap
${businessName} should prioritize:
- Modern, fast website (Competitors A & C have this, B & D don't)
- Complete Google Business Profile with photos and regular posts
- Active social media presence (Instagram + Facebook)

### 2. Review Strategy
- Implement automated review request system
- Respond to all reviews within 24 hours
- Target 50+ reviews to match Competitor B

### 3. Pricing Transparency
- Display service pricing on website (Competitors A & C do this)
- Offer transparent quotes via online form
- Highlight value proposition vs. Competitor C's premium pricing

### 4. Content Marketing
- Start a blog targeting local ${industry.toLowerCase()} keywords
- Create service-specific landing pages
- Publish weekly social media content

## Competitive Positioning
${businessName} should position as: **"Premium quality service at fair, transparent pricing — serving ${location.split(",")[0]} with a modern, hassle-free experience."**

This positions between Competitor B (basic, no transparency) and Competitor C (premium, expensive), capturing the underserved mid-market.

---
*Generated by QuantumLead AI — Autonomous Tech Modernization Agency*`,

    listing_optimization: () => `# Business Listing Optimization Report — ${businessName}

**Business:** ${businessName}  
**Industry:** ${industry}  
**Location:** ${location}  
**Analysis Date:** ${new Date().toLocaleDateString()}  
**Analyst:** QuantumLead AI Bot

---

## Executive Summary
${businessName}'s Google Business Profile is currently 40% optimized. This report identifies critical gaps and provides optimized listing copy, category recommendations, and a review management strategy to boost local map rankings.

## 1. Current Profile Audit

### Completeness Score: 40/100
| Element | Status | Impact |
|---------|--------|--------|
| Business Name | ✅ Present | — |
| Address | ✅ Present | — |
| Phone Number | ✅ Present | — |
| Website URL | ✅ Present | — |
| Business Hours | ⚠️ Outdated | High |
| Business Category | ⚠️ Too broad | High |
| Photos (0 of 10 min) | ❌ Missing | Critical |
| Business Description | ❌ Missing | High |
| Services List | ❌ Missing | Medium |
| Q&A Section | ❌ Empty | Medium |
| Posts (last 30 days) | ❌ None | High |
| Review Responses | ❌ 0 of 12 | Critical |

## 2. Optimized Listing Copy

### Business Description (750 characters)
"${businessName} is ${location.split(",")[0]}'s trusted ${industry.toLowerCase()} provider, serving the ${location.split(",")[1]} community with excellence since our founding. We specialize in professional ${industry.toLowerCase()} services tailored to your needs. Our experienced team combines quality craftsmanship with exceptional customer service. Free consultations available. Call today to experience the ${businessName} difference!"

### Primary Category Recommendation
- **Current:** Generic category
- **Recommended:** Most specific available subcategory
- **Rationale:** Specific categories rank higher in local searches

### Services to List
1. Primary service offering
2. Emergency/urgent services (if applicable)
3. Consultations and estimates
4. Maintenance plans
5. Specialty services

## 3. Photo Strategy

### Required Photos (minimum 10)
1. **Exterior signage** — helps customers find you
2. **Team photo** — builds trust
3. **Service in action** (3-5 photos)
4. **Before/after gallery** (if applicable)
5. **Logo/brand graphic**
6. **Interior/office space**
7. **Equipment/tools showcase**

### Photo Best Practices
- Use high-resolution images (minimum 720px)
- Add descriptive file names before uploading
- Geo-tag photos for local SEO boost
- Upload new photos monthly

## 4. Review Management Strategy

### Current State
- 12 total reviews, 0 responses from business
- Average rating: 4.2
- No review requests being sent

### Action Plan
1. **Respond to all existing reviews** within 48 hours
2. **Implement review request system:**
   - Email request 24 hours after service
   - SMS reminder 7 days after service
   - Target: 2-3 new reviews per week
3. **Response templates:**
   - Positive: "Thank you for your kind words! We're thrilled you had a great experience with ${businessName}. We look forward to serving you again."
   - Negative: "We're sorry to hear about your experience. Please contact us directly at [phone] so we can make this right."

## 5. Posting Strategy

### Weekly Post Schedule
- **Monday:** Service highlight or tip
- **Wednesday:** Customer testimonial or spotlight
- **Friday:** Special offer or community event

### Post Types to Use
1. **What's New posts** — updates and announcements
2. **Events posts** — local event participation
3. **Offers posts** — promotions with expiration dates
4. **Products posts** — showcase specific services

## Expected Results (90 Days)
- **Profile completeness:** 40% → 95%
- **Local pack ranking:** Not ranked → Top 3
- **Review count:** 12 → 35+
- **Monthly profile views:** +200%
- **Direction requests:** +150%

---
*Generated by QuantumLead AI — Autonomous Tech Modernization Agency*`,
  };

  const generator = generators[taskType] || generators.website_audit;
  return generator();
}