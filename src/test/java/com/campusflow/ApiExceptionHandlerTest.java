package com.campusflow;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import com.campusflow.dto.ApiResponse;
import com.campusflow.exception.ApiExceptionHandler;
import com.campusflow.exception.ResourceNotFoundException;
import java.lang.reflect.Method;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.validation.FieldError;
import org.springframework.mock.http.MockHttpInputMessage;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;

class ApiExceptionHandlerTest {

	private ApiExceptionHandler exceptionHandler;

	@BeforeEach
	void setUp() {
		exceptionHandler = new ApiExceptionHandler();
	}

	@Test
	void validationFailureReturnsBadRequestWithFieldDetails() throws Exception {
		Method validationTarget = ValidationTarget.class.getDeclaredMethod("accept", String.class);
		MethodParameter parameter = new MethodParameter(validationTarget, 0);
		BeanPropertyBindingResult bindingResult = new BeanPropertyBindingResult(new Object(), "request");
		bindingResult.addError(new FieldError("request", "name", "must not be blank"));
		MethodArgumentNotValidException exception = new MethodArgumentNotValidException(parameter, bindingResult);

		ResponseEntity<ApiResponse<Void>> response = exceptionHandler.handleValidationFailure(exception);

		assertEquals(400, response.getStatusCode().value());
		assertFalse(response.getBody().success());
		assertEquals("name", response.getBody().errors().getFirst().field());
		assertEquals("must not be blank", response.getBody().errors().getFirst().message());
		assertNotNull(response.getBody().timestamp());
	}

	@Test
	void malformedRequestReturnsBadRequest() {
		HttpMessageNotReadableException exception = new HttpMessageNotReadableException(
				"Malformed JSON", new MockHttpInputMessage(new byte[0]));

		ResponseEntity<ApiResponse<Void>> response = exceptionHandler.handleInvalidRequest(exception);

		assertEquals(400, response.getStatusCode().value());
		assertFalse(response.getBody().success());
		assertEquals("Request body is invalid.", response.getBody().message());
		assertNotNull(response.getBody().timestamp());
	}

	@Test
	void missingResourceReturnsNotFound() {
		ResponseEntity<ApiResponse<Void>> response = exceptionHandler
				.handleResourceNotFound(new ResourceNotFoundException("Requested resource was not found."));

		assertEquals(404, response.getStatusCode().value());
		assertFalse(response.getBody().success());
		assertEquals("The requested resource was not found.", response.getBody().message());
		assertNotNull(response.getBody().timestamp());
	}

	@Test
	void unexpectedErrorDoesNotExposeInternalDetails() {
		ResponseEntity<ApiResponse<Void>> response = exceptionHandler
				.handleUnexpectedError(new IllegalStateException("internal implementation detail"));

		assertEquals(500, response.getStatusCode().value());
		assertFalse(response.getBody().success());
		assertEquals("An unexpected error occurred.", response.getBody().message());
		assertNotNull(response.getBody().timestamp());
	}

	private static final class ValidationTarget {
		@SuppressWarnings("unused")
		private void accept(String name) {
		}
	}
}
