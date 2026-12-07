package com.querypetruz

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class SidecarProtocolTest {
    private fun request(id: Long, method: String, params: JsonObject = buildJsonObject { }) =
        buildJsonObject { put("id", id); put("method", method); put("params", params) }

    @Test
    fun `unsupported methods answer with an error for the same id`() {
        val response = handleRequest(JdbcSession(), request(7, "does:not-exist"))
        assertEquals(7, response["id"]!!.jsonPrimitive.content.toLong())
        assertEquals("Unsupported sidecar method.", response["error"]!!.jsonPrimitive.content)
        assertNull(response["result"])
    }

    @Test
    fun `executing without a connection reports a clear error`() {
        val response = handleRequest(JdbcSession(), request(8, "query:execute", buildJsonObject { put("sql", "select 1") }))
        assertEquals("Connect to a database before executing a query.", response["error"]!!.jsonPrimitive.content)
    }

    @Test
    fun `driver list contains the supported databases`() {
        val result = handleRequest(JdbcSession(), request(9, "connection:drivers"))["result"] as JsonArray
        val types = result.map { it.jsonObject["databaseType"]!!.jsonPrimitive.content }
        assertEquals(listOf("postgresql", "mysql", "clickhouse", "oracle"), types)
        assertTrue(result.all { it.jsonObject["available"]!!.jsonPrimitive.content in setOf("true", "false") })
    }

    @Test
    fun `malformed connection params are rejected without crashing`() {
        val params = buildJsonObject { put("url", "jdbc:none://x"); put("useSsh", true); put("port", "not-a-number") }
        val response = handleRequest(JdbcSession(), request(10, "connection:test", params))
        assertTrue(response["error"]!!.jsonPrimitive.content.isNotBlank())
        assertEquals(10, response["id"]!!.jsonPrimitive.content.toLong())
    }
}
