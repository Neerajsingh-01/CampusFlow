package com.campusflow;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.allOf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.campusflow.controller.HealthController;
import com.campusflow.exception.ApiExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class HealthControllerTest {

	private MockMvc mockMvc;

	@BeforeEach
	void setUp() {
		mockMvc = MockMvcBuilders.standaloneSetup(new HealthController("campusflow"))
				.setControllerAdvice(new ApiExceptionHandler())
				.build();
	}

	@Test
	void healthReturnsVersionedApplicationStatusAndTimestamp() throws Exception {
		mockMvc.perform(get("/api/v1/health"))
				.andExpect(status().isOk())
				.andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
				.andExpect(content().string(allOf(
						containsString("\"success\":true"),
						containsString("\"status\":\"UP\""),
						containsString("\"applicationName\":\"campusflow\""),
						containsString("\"apiVersion\":\"v1\""),
						containsString("\"timestamp\":\""))));
	}
}
