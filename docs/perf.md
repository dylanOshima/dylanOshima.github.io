# Performance Measuring

## Web Vitals
Google [introduced three metrics](https://web.dev/vitals/) that they used to define a *performant* website. This includes:
1. **Largest Contentful Paint (LCP)** - the time taken for the largest content to be rendered onto the screen. This includes `<img>`, and `<video>`. A good score is less than 2.5 seconds, and it's poor if it's anything above 4 seconds.
2. **First Input Delay (FID)** - 
3. **Cumulative Layout Shift (CLS)** - 

[**Largest contentful paint**](https://web.dev/lcp/#measure-lcp-in-javascript) is not just limited to those types of elements, it also includes elements with a background image that uses the `url()` css attribute, or any block level elements that contain text nodes or any inline level elements. The size of elements is indicated by their size on the viewport. This can mean the intrinsic size of images (as opposed to their scaled size), or for text nodes the smallest rectangle that encompasses all the text. I think this is 

### Measuring Web Vitals
Google conveniently [provides several methods](https://web.dev/vitals-measurement-getting-started/) for measuring these three metrics. They offer a [chrome extension](https://github.com/GoogleChrome/web-vitals-extension) that can obnoxiously tell you when a site you're accessing is not performant and which of the three metrics it's lacking in. Another method is the [open source library](https://github.com/GoogleChrome/web-vitals) they created which requires you to embed it in the `<head>` of your site so that it can report every page load. I can also use the [chrome dev tools](https://developers.google.com/web/tools/chrome-devtools/speed/get-started) to get all metrics **but not the first input delay**, since input isn't really recorded.