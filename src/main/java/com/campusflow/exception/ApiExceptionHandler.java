package com.campusflow.exception;

import com.campusflow.dto.ApiError;
import com.campusflow.dto.ApiResponse;
import jakarta.validation.ConstraintViolationException;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
public class ApiExceptionHandler {

	private static final Logger logger = LoggerFactory.getLogger(ApiExceptionHandler.class);

	@ExceptionHandler(HttpMessageNotReadableException.class)
	public ResponseEntity<ApiResponse<Void>> handleInvalidRequest(HttpMessageNotReadableException exception) {
		return ResponseEntity.badRequest().body(ApiResponse.failure("Request body is invalid."));
	}

	@ExceptionHandler(MethodArgumentNotValidException.class)
	public ResponseEntity<ApiResponse<Void>> handleValidationFailure(MethodArgumentNotValidException exception) {
		List<ApiError> errors = exception.getBindingResult().getFieldErrors().stream()
				.map(this::toApiError)
				.toList();
		return ResponseEntity.badRequest().body(ApiResponse.validationFailure("Request validation failed.", errors));
	}

	@ExceptionHandler(ConstraintViolationException.class)
	public ResponseEntity<ApiResponse<Void>> handleConstraintViolation(ConstraintViolationException exception) {
		List<ApiError> errors = exception.getConstraintViolations().stream()
				.map(violation -> new ApiError(violation.getPropertyPath().toString(), violation.getMessage()))
				.toList();
		return ResponseEntity.badRequest().body(ApiResponse.validationFailure("Request validation failed.", errors));
	}

	@ExceptionHandler(ResourceNotFoundException.class)
	public ResponseEntity<ApiResponse<Void>> handleResourceNotFound(ResourceNotFoundException exception) {
		return ResponseEntity.status(HttpStatus.NOT_FOUND)
				.body(ApiResponse.failure("The requested resource was not found."));
	}

	@ExceptionHandler(NoResourceFoundException.class)
	public ResponseEntity<ApiResponse<Void>> handleRouteNotFound(NoResourceFoundException exception) {
		return ResponseEntity.status(HttpStatus.NOT_FOUND)
				.body(ApiResponse.failure("The requested resource was not found."));
	}

	@ExceptionHandler(Exception.class)
	public ResponseEntity<ApiResponse<Void>> handleUnexpectedError(Exception exception) {
		logger.error("Unhandled exception while processing API request", exception);
		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
				.body(ApiResponse.failure("An unexpected error occurred."));
	}

	private ApiError toApiError(FieldError error) {
		String message = error.getDefaultMessage() == null ? "Invalid value." : error.getDefaultMessage();
		return new ApiError(error.getField(), message);
	}
}
