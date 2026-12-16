package com.calculator.app

import org.junit.Assert.assertEquals
import org.junit.Test

class InAppBrowserAddressTest {

    @Test
    fun emptyInputDefaultsToGoogle() {
        assertEquals("https://www.google.com", InAppBrowserActivity.resolveAddressInput(""))
        assertEquals("https://www.google.com", InAppBrowserActivity.resolveAddressInput("   "))
    }

    @Test
    fun preservesHttpsAndUpgradesHttp() {
        assertEquals("https://example.com/path?a=1", InAppBrowserActivity.resolveAddressInput("https://example.com/path?a=1"))
        assertEquals("https://example.com/news", InAppBrowserActivity.resolveAddressInput("http://example.com/news"))
    }

    @Test
    fun convertsBareDomainsToHttps() {
        assertEquals("https://youtube.com", InAppBrowserActivity.resolveAddressInput("youtube.com"))
        assertEquals("https://en.wikipedia.org/wiki/India", InAppBrowserActivity.resolveAddressInput("en.wikipedia.org/wiki/India"))
    }

    @Test
    fun convertsSearchQueriesToGoogleSearch() {
        assertEquals(
            "https://www.google.com/search?q=weather+today",
            InAppBrowserActivity.resolveAddressInput("weather today")
        )
    }
}
