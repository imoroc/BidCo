package com.bidco.api_rest.dto.subasta;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Lo que el usuario decide al crear una subasta. El identificador, el creador, el ganador, el precio final
 * y la URL de la imagen los fija el servidor: no están aquí para que el cliente no pueda enviarlos.
 */
public class SubastaCreateDTO {

    /** Opcional: sin ella, o con una fecha ya pasada, la subasta empieza hoy. */
    private LocalDate fechaInicial;

    @NotBlank(message = "La fecha final es obligatoria")
    private String fechaFinal;

    @NotNull(message = "El precio base es obligatorio")
    @DecimalMin(value = "0", message = "El precio base no puede ser negativo")
    @Digits(integer = 8, fraction = 2, message = "El precio base admite 8 cifras enteras y 2 decimales")
    private BigDecimal precioInicial;

    private boolean subastaNormal;

    @NotBlank(message = "El nombre del artículo es obligatorio")
    @Size(max = 255, message = "El nombre no puede superar los 255 caracteres")
    private String nombreArticulo;

    @NotBlank(message = "La descripción es obligatoria")
    @Size(max = 5000, message = "La descripción no puede superar los 5000 caracteres")
    private String descripcion;

    @NotBlank(message = "La categoría es obligatoria")
    @Size(max = 100, message = "La categoría no puede superar los 100 caracteres")
    private String categoria;

    public LocalDate getFechaInicial() {
        return fechaInicial;
    }

    public void setFechaInicial(LocalDate fechaInicial) {
        this.fechaInicial = fechaInicial;
    }

    public String getFechaFinal() {
        return fechaFinal;
    }

    public void setFechaFinal(String fechaFinal) {
        this.fechaFinal = fechaFinal;
    }

    public BigDecimal getPrecioInicial() {
        return precioInicial;
    }

    public void setPrecioInicial(BigDecimal precioInicial) {
        this.precioInicial = precioInicial;
    }

    public boolean isSubastaNormal() {
        return subastaNormal;
    }

    public void setSubastaNormal(boolean subastaNormal) {
        this.subastaNormal = subastaNormal;
    }

    public String getNombreArticulo() {
        return nombreArticulo;
    }

    public void setNombreArticulo(String nombreArticulo) {
        this.nombreArticulo = nombreArticulo;
    }

    public String getDescripcion() {
        return descripcion;
    }

    public void setDescripcion(String descripcion) {
        this.descripcion = descripcion;
    }

    public String getCategoria() {
        return categoria;
    }

    public void setCategoria(String categoria) {
        this.categoria = categoria;
    }
}
