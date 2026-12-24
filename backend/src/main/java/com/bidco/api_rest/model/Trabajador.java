package com.bidco.api_rest.model;


import jakarta.persistence.*;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "trabajador")
public class Trabajador {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "trabajador_id")
    private Long trabajadorID;

    @Column(name = "nombre_usuario",nullable = false,unique = true)
    private String nombreUsuario;

    @Column(name = "correo_electronico",nullable = false,unique = true)
    private String correoElectronico;

    @Column(nullable = false)
    private String password;

    @Column(name = "rol_trabajador",nullable = false)
    private boolean experto;

    // Versión de sesión: ver V8__version_de_token_de_trabajador.sql.
    @Column(name = "token_version", nullable = false)
    private int tokenVersion = 0;

    @OneToMany(mappedBy = "trabajador",fetch = FetchType.LAZY)
    private List<Comentario> comentarios;

    @OneToMany(mappedBy = "creador",fetch = FetchType.LAZY)
    private List<Sorteo> sorteos;

    public Trabajador(Long trabajadorID, String nombreUsuario, String correoElectronico, String contraseña,boolean experto) {
        this.trabajadorID = trabajadorID;
        this.nombreUsuario = nombreUsuario;
        this.correoElectronico = correoElectronico;
        this.password = contraseña;
        this.experto=experto;
        this.comentarios = new ArrayList<>();
        this.sorteos = new ArrayList<>();
    }

    public Trabajador() {

    }

    public Long getTrabajadorID() {
        return trabajadorID;
    }

    public String getNombreUsuario() {
        return nombreUsuario;
    }

    public String getContraseña() {
        return password;
    }

    public String getCorreoElectronico() {
        return correoElectronico;
    }

    public List<Comentario> getComentarios() {
        return comentarios;
    }

    public List<Sorteo> getSorteos() {
        return sorteos;
    }


    public void setNombreUsuario(String nombreUsuario) {
        this.nombreUsuario = nombreUsuario;
    }

    public void setCorreoElectronico(String correoElectronico) {
        this.correoElectronico = correoElectronico;
    }

    public void setContraseña(String contraseña) {
        this.password = contraseña;
    }

    public void setExperto(boolean experto) {
        this.experto=experto;
    }

    public boolean isExperto() {
        return experto;
    }

    public void setTrabajadorID(Long trabajadorID) {
        this.trabajadorID = trabajadorID;
    }

    public int getTokenVersion() {
        return tokenVersion;
    }

    /** Deja sin validez todos los tokens y sesiones emitidos hasta ahora. */
    public void invalidarSesiones() {
        this.tokenVersion++;
    }

    public boolean getRolTrabajador() {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'getRolTrabajador'");
    }

}
