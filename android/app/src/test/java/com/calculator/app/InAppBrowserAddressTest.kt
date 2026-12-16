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

    @Test
    fun appliesVerifiedEmailAuthUserToGoogleUrlsWhenSessionCookieExists() {
        assertEquals(
            "https://www.google.com?authuser=user%40gmail.com",
            InAppBrowserActivity.applyVerifiedEmailToGoogleUrl(
                "https://www.google.com",
                "user@gmail.com",
                hasGoogleCookie = true
            )
        )
        assertEquals(
            "https://google.com/search?q=news&authuser=user%40gmail.com",
            InAppBrowserActivity.applyVerifiedEmailToGoogleUrl(
                "https://google.com/search?q=news",
                "user@gmail.com",
                hasGoogleCookie = true
            )
        )
        assertEquals(
            "https://www.google.com?authuser=other%40gmail.com",
            InAppBrowserActivity.applyVerifiedEmailToGoogleUrl(
                "https://www.google.com?authuser=other%40gmail.com",
                "user@gmail.com",
                hasGoogleCookie = true
            )
        )
    }

    @Test
    fun skipsVerifiedEmailAuthUserWithoutSessionCookieOrNonGoogleHost() {
        assertEquals(
            "https://www.google.com",
            InAppBrowserActivity.applyVerifiedEmailToGoogleUrl(
                "https://www.google.com",
                "user@gmail.com",
                hasGoogleCookie = false
            )
        )
        assertEquals(
            "https://example.com",
            InAppBrowserActivity.applyVerifiedEmailToGoogleUrl(
                "https://example.com",
                "user@gmail.com",
                hasGoogleCookie = true
            )
        )
    }

    @Test
    fun buildsGoogleAccountSignInUrlWithVerifiedEmail() {
        assertEquals(
            "https://accounts.google.com/AccountChooser?Email=user%40gmail.com&continue=https%3A%2F%2Fwww.google.com",
            InAppBrowserActivity.buildGoogleAccountSignInUrl("user@gmail.com", "https://www.google.com")
        )
        assertEquals(
            "https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fwww.google.com",
            InAppBrowserActivity.buildGoogleAccountSignInUrl("", "http://insecure.example.com")
        )
    }
}
